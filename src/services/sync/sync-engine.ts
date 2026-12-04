import type { SyncRepository } from '@/data/sync-repository';
import { HISTORY_RETENTION_DAYS } from '@/domain/history';

import type { ReminderService } from '../reminder-service';
import { telemetry } from '../telemetry';
import { PUSH_BATCH_SIZE, type RemoteStore } from './remote-store';
import { loadSyncMeta, saveSyncMeta, setSyncState, type SyncMeta } from './sync-status';

export type SyncOutcome = 'ok' | 'skipped' | 'failed';
export type SyncMetaStore = { load(): SyncMeta; save(meta: SyncMeta): void };

export type SyncEngineDeps = {
  service: ReminderService;
  repo: SyncRepository;
  remote: RemoteStore;
  clock: () => number;
  /** The signed-in account, or null when signed out. */
  currentUid: () => string | null;
  /** Called once per failed run (analytics `sync_failed`). */
  onFailed?: () => void;
  /** Where uid/cursor/lastSyncAt live; the kv-store `sync.v1` key by default. */
  meta?: SyncMetaStore;
};

export const PUSH_DEBOUNCE_MS = 2000;
export const MAX_BACKOFF_MS = 300_000;
/** Remote history is pruned at most this often per account (each prune costs a query). */
export const PRUNE_INTERVAL_MS = 86_400_000;

const DAY_MS = 86_400_000;

const EMPTY_META: SyncMeta = { uid: null, cursor: 0, lastSyncAt: null, lastPruneAt: null };

/**
 * Backup and eventual sync with the remote store: pull (last write wins through ReminderService),
 * then push the outbox. One run at a time; never throws.
 */
export class SyncEngine {
  private current: Promise<SyncOutcome> | null = null;
  private followUp: Promise<SyncOutcome> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private failures = 0;
  /** Bumped by reset(): a run started before it must not write its account or status back. */
  private generation = 0;
  /** While true (account deletion) nothing runs or schedules. */
  private suspended = false;
  private readonly meta: SyncMetaStore;

  constructor(private readonly deps: SyncEngineDeps) {
    this.meta = deps.meta ?? { load: loadSyncMeta, save: saveSyncMeta };
  }

  /**
   * Runs the pipeline now. A call while a run is in progress coalesces with any others into one
   * follow-up run, and resolves with that run's outcome.
   */
  syncNow(): Promise<SyncOutcome> {
    if (this.followUp) return this.followUp;
    if (this.current) {
      this.followUp = this.current.then(() => {
        this.followUp = null;
        return this.start();
      });
      return this.followUp;
    }
    return this.start();
  }

  /** Debounced sync after a local change; waits longer after consecutive failures. */
  schedulePush(): void {
    if (this.suspended) return;
    this.cancelTimer();
    const delay = Math.min(PUSH_DEBOUNCE_MS * 2 ** this.failures, MAX_BACKOFF_MS);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.syncNow();
    }, delay);
  }

  /**
   * Holds sync off (account deletion): cancels the pending push and waits for any run in progress.
   * syncNow() and schedulePush() do nothing until resume().
   */
  async suspend(): Promise<void> {
    this.suspended = true;
    this.cancelTimer();
    while (this.current || this.followUp) await Promise.allSettled([this.current, this.followUp]);
  }

  resume(): void {
    this.suspended = false;
  }

  /** Forgets the account (sign-out, deletion). Local rows and the outbox are kept. */
  reset(): void {
    this.cancelTimer();
    this.generation += 1;
    this.failures = 0;
    this.meta.save(EMPTY_META);
    setSyncState({ phase: 'off', lastSyncAt: null });
  }

  private start(): Promise<SyncOutcome> {
    const run = this.run().finally(() => {
      if (this.current === run) this.current = null;
    });
    this.current = run;
    return run;
  }

  private async run(): Promise<SyncOutcome> {
    const uid = this.deps.currentUid();
    if (uid === null || this.suspended) return 'skipped';
    const generation = this.generation;
    const live = () => generation === this.generation;
    // Sign-out (reset) or account deletion (suspend) cancels the run: it stops pushing, and an error it
    // then hits is not a sync failure.
    const cancelled = () => !live() || this.suspended;
    const endCancelled = (): SyncOutcome => {
      if (live()) setSyncState({ phase: 'idle' }); // suspended only; a reset already turned the status off
      return 'skipped';
    };
    const { repo, remote, service } = this.deps;
    // Outbox reads/writes take turns with service writes (never a half-done transaction); network calls do not.
    const local = <T>(op: () => Promise<T>) => service.exclusive(op);

    setSyncState({ phase: 'syncing' });
    let rejected = 0;
    try {
      let meta = this.meta.load();
      if (meta.uid !== uid) {
        // Another account (or none) synced last: this account gets every local row, pulled from scratch.
        await local(() => repo.enqueueAll());
        meta = { uid, cursor: 0, lastSyncAt: null, lastPruneAt: null };
        if (live()) this.meta.save(meta);
      }

      const pulled = await remote.pull(uid, meta.cursor);
      if (pulled.skipped > 0) telemetry.captureCount('sync.malformedDocsSkipped', pulled.skipped, 'sync.pull');
      await service.applyRemote({ reminders: pulled.reminders, occurrences: pulled.occurrences });
      meta = { ...meta, cursor: pulled.cursor };
      if (live()) this.meta.save(meta);

      while (!cancelled()) {
        const entries = await local(() => repo.pendingOutbox(PUSH_BATCH_SIZE));
        if (entries.length === 0) break;
        const rows = await local(() => repo.loadForPush(entries));
        if (rows.reminders.length + rows.occurrences.length > 0) rejected += (await remote.push(uid, rows)).rejected;
        // Rejected docs are dropped too (they would stall the outbox); an entry re-queued meanwhile has a
        // higher seq and is pushed next.
        await local(() => repo.ack(entries));
      }
      if (cancelled()) return endCancelled();

      // Pushed: the backup drops settled history past retention, as refresh does locally (a batch per day).
      const now = this.deps.clock();
      if (meta.lastPruneAt === null || now - meta.lastPruneAt >= PRUNE_INTERVAL_MS) {
        await remote.pruneHistory(uid, now - HISTORY_RETENTION_DAYS * DAY_MS);
        meta = { ...meta, lastPruneAt: now };
      }
      if (cancelled()) return endCancelled();
      const lastSyncAt = this.deps.clock();
      this.meta.save({ ...meta, lastSyncAt });
      this.failures = 0;
      setSyncState({ phase: 'idle', lastSyncAt });
      return 'ok';
    } catch (e) {
      if (cancelled()) return endCancelled();
      telemetry.captureException(e, { op: 'sync' });
      this.deps.onFailed?.();
      this.failures += 1;
      setSyncState({ phase: 'error' });
      return 'failed';
    } finally {
      if (rejected > 0) telemetry.captureCount('sync.docsRejected', rejected, 'sync.push');
    }
  }

  private cancelTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }
}
