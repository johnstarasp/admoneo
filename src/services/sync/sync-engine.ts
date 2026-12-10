import type { OutboxEntry, SyncRepository } from '@/data/sync-repository';
import type { Note, NoteCategory } from '@/domain/notes';
import { HISTORY_RETENTION_DAYS } from '@/domain/history';

import type { ReminderService } from '../reminder-service';
import { telemetry } from '../telemetry';
import { PUSH_BATCH_SIZE, type RemoteStore } from './remote-store';
import { EMPTY_SYNC_META, loadSyncMeta, saveSyncMeta, setSyncState, type SyncMeta } from './sync-status';

export type SyncOutcome = 'ok' | 'skipped' | 'failed';
export type SyncMetaStore = { load(): SyncMeta; save(meta: SyncMeta): void };

/** Where pulled notes and categories are merged (NoteService.applyRemote). */
export type NotesApplier = { applyRemote(changes: { notes: Note[]; categories: NoteCategory[] }): Promise<number> };

export type SyncEngineDeps = {
  service: ReminderService;
  notes: NotesApplier;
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
/**
 * A push waits for 2 s without changes, but never longer than this after the first change it is waiting for: a long
 * typing session (autosave every second or so) is still backed up as it goes.
 */
export const PUSH_MAX_WAIT_MS = 30_000;
export const MAX_BACKOFF_MS = 300_000;
/** Remote history is pruned at most this often per account (each prune costs a query). */
export const PRUNE_INTERVAL_MS = 86_400_000;

const DAY_MS = 86_400_000;

/** Some rows were refused as a whole and stay queued: the run counts as failed. */
class DeferredPushError extends Error {}


/**
 * Backup and eventual sync with the remote store: pull (last write wins through ReminderService),
 * then push the outbox. One run at a time; never throws.
 */
export class SyncEngine {
  private current: Promise<SyncOutcome> | null = null;
  private followUp: Promise<SyncOutcome> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** When the change the pending push is waiting for first came (for PUSH_MAX_WAIT_MS); null when none waits. */
  private waitingSince: number | null = null;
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

  /**
   * Debounced sync after a local change, at most PUSH_MAX_WAIT_MS after the first change still waiting; waits longer
   * after consecutive failures.
   */
  schedulePush(): void {
    if (this.suspended) return;
    const now = this.deps.clock();
    const waitingSince = this.waitingSince ?? now;
    this.cancelTimer();
    this.waitingSince = waitingSince;
    const delay =
      this.failures > 0
        ? Math.min(PUSH_DEBOUNCE_MS * 2 ** this.failures, MAX_BACKOFF_MS)
        : Math.max(0, Math.min(PUSH_DEBOUNCE_MS, waitingSince + PUSH_MAX_WAIT_MS - now));
    this.timer = setTimeout(() => {
      this.timer = null;
      this.waitingSince = null;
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
    this.meta.save(EMPTY_SYNC_META);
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
    let deferred = 0;
    try {
      let meta = this.meta.load();
      if (meta.uid !== uid) {
        // Another account (or none) synced last: this account gets every local row, pulled from scratch.
        await local(() => repo.enqueueAll());
        meta = { ...EMPTY_SYNC_META, uid };
        if (live()) this.meta.save(meta);
      }

      const pulled = await remote.pull(uid, meta.cursor, meta.notesCursor);
      if (pulled.skipped > 0) telemetry.captureCount('sync.malformedDocsSkipped', pulled.skipped, 'sync.pull');
      // Notes first: a pulled reminder's link is then checked against the note tombstones already known.
      await this.deps.notes.applyRemote({ notes: pulled.notes, categories: pulled.categories });
      await service.applyRemote({ reminders: pulled.reminders, occurrences: pulled.occurrences });
      meta = { ...meta, cursor: pulled.cursor, notesCursor: pulled.notesCursor };
      if (live()) this.meta.save(meta);

      // Pages through the outbox by seq. Deferred entries (a collection the rules refuse as a whole) stay queued and
      // are passed over, so they never block the rest; an entry re-queued meanwhile has a higher seq and comes later.
      let afterSeq = 0;
      while (!cancelled()) {
        const entries = await local(() => repo.pendingOutbox(PUSH_BATCH_SIZE, afterSeq));
        if (entries.length === 0) break;
        afterSeq = entries[entries.length - 1].seq;
        const rows = await local(() => repo.loadForPush(entries));
        const count = rows.reminders.length + rows.occurrences.length + rows.notes.length + rows.categories.length;
        const result = count > 0 ? await remote.push(uid, rows) : { rejected: 0, deferred: [] };
        rejected += result.rejected;
        deferred += result.deferred.length;
        // Rejected docs are dropped too (they would stall the outbox); deferred ones are kept.
        const keep = new Set(result.deferred.map((d) => `${d.kind}:${d.id}`));
        const done: OutboxEntry[] = entries.filter((e) => !keep.has(`${e.kind}:${e.id}`));
        await local(() => repo.ack(done));
        // Nothing went through (the account is refused): stop rather than probe every page.
        if (count > 0 && result.deferred.length === count) break;
      }
      if (cancelled()) return endCancelled();
      // Kept rows are not backed up yet: report the run as failed so Settings says so and the retry backs off.
      if (deferred > 0) throw new DeferredPushError();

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
      // Deferral is counted below (sync.docsDeferred), not reported as a crash on every run.
      if (!(e instanceof DeferredPushError)) telemetry.captureException(e, { op: 'sync' });
      this.deps.onFailed?.();
      this.failures += 1;
      setSyncState({ phase: 'error' });
      return 'failed';
    } finally {
      if (rejected > 0) telemetry.captureCount('sync.docsRejected', rejected, 'sync.push');
      if (deferred > 0) telemetry.captureCount('sync.docsDeferred', deferred, 'sync.push');
    }
  }

  private cancelTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.waitingSince = null;
  }
}
