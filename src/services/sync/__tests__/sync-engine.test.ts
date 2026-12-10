import { recordError, setAttribute } from '@react-native-firebase/crashlytics';
import Storage from 'expo-sqlite/kv-store';
import { FakeRemoteStore } from '@test/support/fake-remote-store';
import { makeOccurrence } from '@test/support/fixtures';
import { createNodeDb } from '@test/support/node-db';

import { migrate } from '@/data/db/migrations';
import { createSerialQueue } from '@/data/db/serial-queue';
import { NoteCategoryRepository } from '@/data/note-category-repository';
import { NoteRepository } from '@/data/note-repository';
import { OccurrenceRepository } from '@/data/occurrence-repository';
import { ReminderRepository } from '@/data/reminder-repository';
import { updateSettings } from '@/data/settings';
import { SyncRepository } from '@/data/sync-repository';
import type { PlannedAlert } from '@/domain/alert-plan';
import { HISTORY_RETENTION_DAYS } from '@/domain/history';
import { occurrenceId } from '@/domain/ids';
import { toOccurrenceDoc } from '@/domain/sync-docs';
import type { AlertScheduler } from '@/services/alert-scheduler';
import { NoteService } from '@/services/note-service';
import { type ReminderDraft, ReminderService } from '@/services/reminder-service';
import { SyncEngine, type SyncMetaStore } from '@/services/sync/sync-engine';
import { getSyncState, loadSyncMeta, setSyncState, type SyncMeta } from '@/services/sync/sync-status';
import { telemetry } from '@/services/telemetry';

let mockSeq = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `uuid-${++mockSeq}` }));

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
// Thu 3 Dec 2026, 08:00 Europe/Athens
const T0 = new Date(2026, 11, 3, 8, 0).getTime();
const UID = 'user-1';

class RecordingScheduler implements AlertScheduler {
  plans: PlannedAlert[][] = [];
  dismissals: ReadonlySet<string>[] = [];
  presented: string[] = [];
  /** While set, apply() waits for it (a service mutation held in flight). */
  hold: Promise<void> | null = null;
  isAlarmSupported(): boolean {
    return true;
  }
  async presentedOccurrenceIds(): Promise<string[]> {
    return this.presented;
  }
  async apply(plan: PlannedAlert[], dismissIds: ReadonlySet<string>): Promise<void> {
    if (this.hold) await this.hold;
    this.plans.push(plan);
    this.dismissals.push(dismissIds);
  }
  get last(): PlannedAlert[] {
    return this.plans[this.plans.length - 1] ?? [];
  }
  get lastDismissed(): string[] {
    return [...(this.dismissals[this.dismissals.length - 1] ?? [])];
  }
}

/** Per-device sync meta, so two engines in one test do not share the kv-store key. */
function memoryMeta(): SyncMetaStore & { value: SyncMeta } {
  return {
    value: { uid: null, cursor: 0, notesCursor: 0, lastSyncAt: null, lastPruneAt: null },
    load() {
      return this.value;
    },
    save(m) {
      this.value = m;
    },
  };
}

type Device = {
  service: ReminderService;
  notes: NoteService;
  repo: SyncRepository;
  scheduler: RecordingScheduler;
  engine: SyncEngine;
  meta: ReturnType<typeof memoryMeta>;
  now: number;
  uid: string | null;
  onFailed: jest.Mock;
};

async function makeDevice(remote: FakeRemoteStore, opts: { uid?: string | null; kvMeta?: boolean } = {}): Promise<Device> {
  const db = createNodeDb();
  await migrate(db);
  const scheduler = new RecordingScheduler();
  const repo = new SyncRepository(db);
  const meta = memoryMeta();
  const onFailed = jest.fn();
  const d = { scheduler, repo, meta, now: T0, uid: opts.uid === undefined ? UID : opts.uid, onFailed } as Device;
  const queue = createSerialQueue();
  d.service = new ReminderService({
    db,
    reminders: new ReminderRepository(db),
    occurrences: new OccurrenceRepository(db),
    scheduler,
    clock: () => d.now,
    queue,
  });
  const service = d.service;
  d.notes = new NoteService({
    db,
    queue,
    notes: new NoteRepository(db),
    categories: new NoteCategoryRepository(db),
    unlinkNote: (noteId) => service.unlinkNote(noteId),
    clock: () => d.now,
  });
  d.engine = new SyncEngine({
    service: d.service,
    notes: d.notes,
    repo,
    remote,
    clock: () => d.now,
    currentUid: () => d.uid,
    onFailed,
    ...(opts.kvMeta ? {} : { meta }),
  });
  return d;
}

function draft(partial: Partial<ReminderDraft> = {}): ReminderDraft {
  return {
    title: 'Take medication',
    note: null,
    alertMode: 'alarm',
    schedule: { type: 'once', dueAt: T0 + HOUR },
    snoozeMinutes: 10,
    ...partial,
  };
}

async function createOn(d: Device, partial: Partial<ReminderDraft> = {}) {
  const res = await d.service.create(draft(partial));
  if (!res.ok) throw new Error('create failed');
  return res.value;
}

let remote: FakeRemoteStore;

beforeEach(() => {
  remote = new FakeRemoteStore();
  Storage.clear();
  updateSettings({ diagnosticsConsent: 'unknown' }); // the settings cache outlives Storage.clear()
  setSyncState({ phase: 'off', lastSyncAt: null });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('SyncEngine.syncNow', () => {
  it('is skipped without a signed-in user and calls no remote', async () => {
    const a = await makeDevice(remote, { uid: null });
    await createOn(a);
    expect(await a.engine.syncNow()).toBe('skipped');
    expect(remote.calls).toEqual([]);
    expect(getSyncState().phase).toBe('off');
  });

  it('first sync pushes every local reminder with its occurrences and empties the outbox', async () => {
    const a = await makeDevice(remote);
    const r1 = await createOn(a, { title: 'One' });
    const r2 = await createOn(a, { title: 'Two', schedule: { type: 'once', dueAt: T0 + 2 * HOUR } });

    expect(await a.engine.syncNow()).toBe('ok');

    expect(remote.reminder(UID, r1.id)?.title).toBe('One');
    expect(remote.reminder(UID, r2.id)?.title).toBe('Two');
    expect(remote.occurrenceIdsOf(UID, r1.id)).toEqual([occurrenceId(r1.id, T0 + HOUR)]);
    expect(remote.occurrenceIdsOf(UID, r2.id)).toEqual([occurrenceId(r2.id, T0 + 2 * HOUR)]);
    expect(await a.repo.outboxSize()).toBe(0);
    expect(getSyncState()).toEqual({ phase: 'idle', lastSyncAt: T0 });
    expect(a.meta.value).toEqual({ uid: UID, cursor: 0, notesCursor: 0, lastSyncAt: T0, lastPruneAt: T0 });
  });

  it('queues every local row again when the signed-in user changes', async () => {
    const a = await makeDevice(remote);
    const r = await createOn(a);
    await a.engine.syncNow();
    expect(remote.reminder('user-2', r.id)).toBeNull();

    a.uid = 'user-2';
    expect(await a.engine.syncNow()).toBe('ok');
    expect(remote.reminder('user-2', r.id)?.title).toBe('Take medication');
    expect(remote.occurrenceIdsOf('user-2', r.id)).toHaveLength(1);
    expect(a.meta.value.uid).toBe('user-2');
  });

  it('converges two devices, last write wins', async () => {
    const a = await makeDevice(remote);
    const b = await makeDevice(remote);

    const r = await createOn(a, { title: 'Original' });
    expect(await a.engine.syncNow()).toBe('ok');

    expect(await b.engine.syncNow()).toBe('ok');
    expect((await b.service.get(r.id))?.title).toBe('Original');
    expect(b.scheduler.last.map((p) => p.reminderId)).toContain(r.id);

    b.now = T0 + 10 * MIN;
    await b.service.update(r.id, draft({ title: 'From B' }));
    expect(await b.engine.syncNow()).toBe('ok');

    a.now = T0 + 11 * MIN;
    expect(await a.engine.syncNow()).toBe('ok');
    expect((await a.service.get(r.id))?.title).toBe('From B');

    // B edits again; A edits the note before pulling, but with an older updatedAt than B's edit.
    b.now = T0 + 30 * MIN;
    await b.service.update(r.id, draft({ title: 'From B again' }));
    expect(await b.engine.syncNow()).toBe('ok');
    a.now = T0 + 20 * MIN;
    await a.service.update(r.id, draft({ title: 'From B', note: 'A note' }));

    a.now = T0 + 31 * MIN;
    expect(await a.engine.syncNow()).toBe('ok');
    const onA = await a.service.get(r.id);
    expect(onA).toMatchObject({ title: 'From B again', note: null, updatedAt: T0 + 30 * MIN });
    expect(remote.reminder(UID, r.id)).toMatchObject({ title: 'From B again', note: null, updatedAt: T0 + 30 * MIN });
    expect(await a.repo.outboxSize()).toBe(0);
  });

  it('converges when a newer push lands between a pull and an older push', async () => {
    const a = await makeDevice(remote);
    const b = await makeDevice(remote);
    const r = await createOn(a, { title: 'Original' });
    await a.engine.syncNow();
    await b.engine.syncNow();

    a.now = T0 + 5 * MIN;
    await a.service.update(r.id, draft({ title: 'From A (older)' }));
    b.now = T0 + 10 * MIN;
    await b.service.update(r.id, draft({ title: 'From B (newer)' }));

    // A has pulled; B pushes its newer edit; then A's older push overwrites it.
    remote.onPush = async () => {
      remote.onPush = null;
      expect(await b.engine.syncNow()).toBe('ok');
    };
    a.now = T0 + 11 * MIN;
    expect(await a.engine.syncNow()).toBe('ok');
    expect(remote.reminder(UID, r.id)?.title).toBe('From A (older)');

    // One more round on both.
    b.now = T0 + 12 * MIN;
    expect(await b.engine.syncNow()).toBe('ok');
    a.now = T0 + 13 * MIN;
    expect(await a.engine.syncNow()).toBe('ok');

    expect(remote.reminder(UID, r.id)?.title).toBe('From B (newer)');
    expect((await a.service.get(r.id))?.title).toBe('From B (newer)');
    expect((await b.service.get(r.id))?.title).toBe('From B (newer)');
    expect(await a.repo.outboxSize()).toBe(0);
    expect(await b.repo.outboxSize()).toBe(0);
  });

  it('a Done made offline survives a later pristine (and a missed) row from another device', async () => {
    const daily9 = { type: 'repeat' as const, rule: { kind: 'daily' as const, time: { hour: 9, minute: 0 } }, startsAt: T0 };
    const a = await makeDevice(remote);
    const b = await makeDevice(remote);
    const r = await createOn(a, { schedule: daily9 });
    await a.engine.syncNow();
    await b.engine.syncNow();
    const today = occurrenceId(r.id, new Date(2026, 11, 3, 9, 0).getTime());
    const tomorrow = occurrenceId(r.id, new Date(2026, 11, 4, 9, 0).getTime());

    // A, offline: Done today at 09:05 (reconcile plans tomorrow), then Done tomorrow early.
    a.now = new Date(2026, 11, 3, 9, 5).getTime();
    expect(await a.service.markDone(today)).toBe('done');
    expect(await a.service.markDone(tomorrow)).toBe('done');

    // B, next day after 09:00: today's row closes as missed there; tomorrow's is generated pristine now.
    b.now = new Date(2026, 11, 4, 9, 30).getTime();
    await b.service.refresh();
    const onB = await b.service.loadReminderOccurrences(r.id);
    expect(onB.find((o) => o.id === tomorrow)).toMatchObject({ status: 'pending', snoozeCount: 0, updatedAt: b.now });
    expect(onB.find((o) => o.id === today)?.status).toBe('missed');
    expect(await b.engine.syncNow()).toBe('ok');

    a.now = new Date(2026, 11, 4, 9, 35).getTime();
    expect(await a.engine.syncNow()).toBe('ok');
    b.now = new Date(2026, 11, 4, 9, 40).getTime();
    expect(await b.engine.syncNow()).toBe('ok');

    for (const id of [today, tomorrow]) {
      expect((await a.service.loadReminderOccurrences(r.id)).find((o) => o.id === id)?.status).toBe('done');
      expect((await b.service.loadReminderOccurrences(r.id)).find((o) => o.id === id)?.status).toBe('done');
      expect(remote.occurrence(UID, id)?.status).toBe('done');
    }
    expect(b.scheduler.last.map((p) => p.id)).not.toContain(tomorrow);
  });

  it('delivers a delete to the other device and cancels its alert', async () => {
    const a = await makeDevice(remote);
    const b = await makeDevice(remote);
    const r = await createOn(a);
    const occId = occurrenceId(r.id, T0 + HOUR);
    await a.engine.syncNow();
    await b.engine.syncNow();
    expect(b.scheduler.last.map((p) => p.id)).toContain(occId);

    a.now = T0 + 5 * MIN;
    await a.service.deleteReminder(r.id);
    await a.engine.syncNow();
    expect(remote.reminder(UID, r.id)?.deletedAt).toBe(T0 + 5 * MIN);

    b.now = T0 + 6 * MIN;
    b.scheduler.presented = [occId];
    expect(await b.engine.syncNow()).toBe('ok');
    expect(await b.service.get(r.id)).toBeNull();
    expect(b.scheduler.last.map((p) => p.reminderId)).not.toContain(r.id);
    expect(b.scheduler.lastDismissed).toContain(occId);
  });

  it('keeps the outbox when a push fails and pushes it on the next run', async () => {
    const capture = jest.spyOn(telemetry, 'captureException');
    const a = await makeDevice(remote);
    const r = await createOn(a);
    const queued = await a.repo.outboxSize();
    expect(queued).toBeGreaterThan(0);

    remote.failNextPush();
    expect(await a.engine.syncNow()).toBe('failed');
    expect(await a.repo.outboxSize()).toBe(queued);
    expect(getSyncState().phase).toBe('error');
    expect(capture).toHaveBeenCalledWith(expect.any(Error), { op: 'sync' });
    expect(a.onFailed).toHaveBeenCalledTimes(1);

    a.now = T0 + MIN;
    expect(await a.engine.syncNow()).toBe('ok');
    expect(await a.repo.outboxSize()).toBe(0);
    expect(remote.reminder(UID, r.id)).not.toBeNull();
    expect(getSyncState()).toEqual({ phase: 'idle', lastSyncAt: T0 + MIN });
  });

  it('reports syncing while a run is in progress', async () => {
    const a = await makeDevice(remote);
    await createOn(a);
    let during: string | null = null;
    remote.onPush = async () => {
      during = getSyncState().phase;
    };
    await a.engine.syncNow();
    expect(during).toBe('syncing');
  });

  it('pushes again a row edited while its push was in flight', async () => {
    const a = await makeDevice(remote);
    const r = await createOn(a, { title: 'Before' });
    remote.onPush = async () => {
      remote.onPush = null;
      a.now = T0 + MIN;
      await a.service.update(r.id, draft({ title: 'Edited in flight' }));
    };

    expect(await a.engine.syncNow()).toBe('ok');
    await a.engine.syncNow();

    expect(remote.reminder(UID, r.id)?.title).toBe('Edited in flight');
    expect(await a.repo.outboxSize()).toBe(0);
  });

  it('runs the pipeline at most twice for concurrent calls', async () => {
    const a = await makeDevice(remote);
    await createOn(a);
    const results = await Promise.all([a.engine.syncNow(), a.engine.syncNow(), a.engine.syncNow()]);
    expect(results).toEqual(['ok', 'ok', 'ok']);
    expect(remote.count('pull')).toBe(2);
  });

  it('a pull that applies nothing (the overlap re-reads known docs) does not re-plan alerts', async () => {
    const a = await makeDevice(remote);
    await createOn(a);
    await a.engine.syncNow();
    const plans = a.scheduler.plans.length;
    a.now = T0 + MIN;
    expect(await a.engine.syncNow()).toBe('ok');
    expect(remote.pulls[remote.pulls.length - 1].reminders).toHaveLength(1); // re-read, already known
    expect(a.scheduler.plans).toHaveLength(plans);
  });

  it('skips a malformed remote doc, leaves the local row and still succeeds', async () => {
    const a = await makeDevice(remote);
    const r = await createOn(a);
    await a.engine.syncNow();
    const before = await a.service.get(r.id);

    remote.putRaw(UID, 'reminders', r.id, { v: 1, title: '', updatedAt: T0 + HOUR });
    a.now = T0 + MIN;
    expect(await a.engine.syncNow()).toBe('ok');
    expect(remote.pulls[remote.pulls.length - 1].skipped).toBe(1);
    expect(await a.service.get(r.id)).toEqual(before);
  });

  it('reports the count of malformed remote docs to Crashlytics, never their ids', async () => {
    updateSettings({ diagnosticsConsent: 'granted' });
    jest.mocked(recordError).mockClear();
    const a = await makeDevice(remote);
    remote.putRaw(UID, 'reminders', 'secret-id', { v: 1 });
    remote.putRaw(UID, 'occurrences', 'secret-occ', null);
    expect(await a.engine.syncNow()).toBe('ok');
    expect(recordError).toHaveBeenCalledTimes(1);
    const recorded = jest.mocked(recordError).mock.calls[0][1];
    expect(recorded.message).toBe('sync.pull: 2 malformed remote docs skipped');
    expect(JSON.stringify([recorded.message, recorded.stack])).not.toMatch(/secret/);
    expect(setAttribute).toHaveBeenCalledWith(expect.anything(), 'op', 'sync.pull');

    jest.mocked(recordError).mockClear();
    a.now = T0 + MIN;
    remote.putRaw(UID, 'reminders', 'other', { v: 1 });
    await a.engine.syncNow();
    expect(recordError).toHaveBeenCalledTimes(1);
    const clean = await makeDevice(new FakeRemoteStore());
    jest.mocked(recordError).mockClear();
    await clean.engine.syncNow();
    expect(recordError).not.toHaveBeenCalled();
  });

  it('sends no malformed-docs report without diagnostics consent', async () => {
    jest.mocked(recordError).mockClear();
    const a = await makeDevice(remote);
    remote.putRaw(UID, 'reminders', 'secret-id', { v: 1 });
    expect(await a.engine.syncNow()).toBe('ok');
    expect(recordError).not.toHaveBeenCalled();
  });

  it('reads the outbox only after an in-flight service write finishes, without holding back the network', async () => {
    const a = await makeDevice(remote);
    await a.engine.syncNow(); // account set: the next run starts with the pull
    // applyRemote also queues behind the service; stub it so only the outbox read itself can wait.
    jest.spyOn(a.service, 'applyRemote').mockResolvedValue(0);

    let release!: () => void;
    a.scheduler.hold = new Promise<void>((res) => (release = res));
    const outboxRead = jest.spyOn(a.repo, 'pendingOutbox');
    let created = false;
    const create = a.service.create(draft({ title: 'In flight' })).then((r) => {
      created = true;
      return r;
    });
    const sync = a.engine.syncNow();
    for (let i = 0; i < 20; i++) await Promise.resolve();
    await new Promise((res) => setImmediate(res));

    expect(remote.count('pull')).toBe(2); // the network call did not wait for the service
    expect(outboxRead).not.toHaveBeenCalled();
    expect(created).toBe(false);

    release();
    a.scheduler.hold = null;
    const res = await create;
    expect(await sync).toBe('ok');
    expect(outboxRead).toHaveBeenCalled();
    if (!res.ok) throw new Error('create failed');
    expect(remote.reminder(UID, res.value.id)?.title).toBe('In flight');
  });

  it('a uid change queues every row only after an in-flight service write finishes', async () => {
    const a = await makeDevice(remote);
    let release!: () => void;
    a.scheduler.hold = new Promise<void>((res) => (release = res));
    const enqueue = jest.spyOn(a.repo, 'enqueueAll');
    const create = a.service.create(draft());
    const sync = a.engine.syncNow();
    await new Promise((res) => setImmediate(res));
    expect(enqueue).not.toHaveBeenCalled();
    release();
    a.scheduler.hold = null;
    await create;
    expect(await sync).toBe('ok');
    expect(enqueue).toHaveBeenCalledTimes(1);
  });

  it('persists uid, cursor and lastSyncAt in the kv-store by default', async () => {
    const a = await makeDevice(remote, { kvMeta: true });
    await createOn(a);
    await a.engine.syncNow();
    a.now = T0 + MIN;
    await a.engine.syncNow();
    const meta = loadSyncMeta();
    expect(meta.uid).toBe(UID);
    expect(meta.cursor).toBeGreaterThan(0);
    expect(meta.lastSyncAt).toBe(T0 + MIN);
    expect(JSON.parse(Storage.getItemSync('sync.v1') ?? 'null')).toEqual(meta);
  });
});

describe('SyncEngine rejected docs and remote history', () => {
  it('drops a doc the security rules reject, reports the count once and keeps pushing the rest', async () => {
    const capture = jest.spyOn(telemetry, 'captureCount');
    const a = await makeDevice(remote);
    const bad = await createOn(a, { title: 'Rejected' });
    const good = await createOn(a, { title: 'Accepted' });
    remote.deniedIds.add(bad.id);

    expect(await a.engine.syncNow()).toBe('ok');
    expect(remote.reminder(UID, bad.id)).toBeNull();
    expect(remote.reminder(UID, good.id)?.title).toBe('Accepted');
    expect(remote.occurrenceIdsOf(UID, bad.id)).toHaveLength(1);
    expect(await a.repo.outboxSize()).toBe(0);
    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith('sync.docsRejected', 1, 'sync.push');
    expect(a.onFailed).not.toHaveBeenCalled();

    capture.mockClear();
    a.now = T0 + MIN;
    expect(await a.engine.syncNow()).toBe('ok');
    expect(capture).not.toHaveBeenCalled();
  });

  it('a batch whose docs are all rejected one by one is refused as a whole: the run fails and the outbox is kept', async () => {
    const capture = jest.spyOn(telemetry, 'captureCount');
    const a = await makeDevice(remote);
    const r = await createOn(a);
    remote.deniedIds.add(r.id);
    remote.deniedIds.add(occurrenceId(r.id, T0 + HOUR));
    const queued = await a.repo.outboxSize();

    expect(await a.engine.syncNow()).toBe('failed');
    expect(await a.repo.outboxSize()).toBe(queued);
    expect(a.onFailed).toHaveBeenCalledTimes(1);
    // Kept, not rejected: only the deferral is counted.
    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith('sync.docsDeferred', 2, 'sync.push');
  });

  it('prunes remote history at most once per 24 h per account', async () => {
    const a = await makeDevice(remote);
    await a.engine.syncNow();
    expect(remote.count('pruneHistory')).toBe(1);
    a.now = T0 + 23 * HOUR;
    await a.engine.syncNow();
    expect(remote.count('pruneHistory')).toBe(1);
    a.now = T0 + DAY;
    await a.engine.syncNow();
    expect(remote.count('pruneHistory')).toBe(2);
    expect(a.meta.value.lastPruneAt).toBe(T0 + DAY);

    a.engine.reset(); // a new sign-in prunes again at once
    a.now = T0 + DAY + MIN;
    await a.engine.syncNow();
    expect(remote.count('pruneHistory')).toBe(3);
  });

  it('after a successful push, deletes remote settled occurrences older than the retention window', async () => {
    const a = await makeDevice(remote);
    await createOn(a);
    const cutoff = T0 - HISTORY_RETENTION_DAYS * DAY;
    const put = (id: string, fireAt: number, status: 'done' | 'missed' | 'pending', deletedAt: number | null = null) =>
      remote.putRaw(
        UID,
        'occurrences',
        id,
        toOccurrenceDoc(makeOccurrence({ id, reminderId: 'gone', fireAt, scheduledAt: fireAt, status, deletedAt })),
      );
    put('old-done', cutoff - 1, 'done');
    put('old-missed', cutoff - DAY, 'missed');
    put('old-pending', cutoff - DAY, 'pending');
    put('recent-done', cutoff + 1, 'done');
    put('old-pending-tombstone', cutoff - DAY, 'pending', cutoff - 2 * DAY);

    expect(await a.engine.syncNow()).toBe('ok');
    expect(remote.occurrence(UID, 'old-done')).toBeNull();
    expect(remote.occurrence(UID, 'old-missed')).toBeNull();
    expect(remote.occurrence(UID, 'old-pending')).not.toBeNull();
    expect(remote.occurrence(UID, 'recent-done')).not.toBeNull();
    expect(remote.occurrence(UID, 'old-pending-tombstone')).toBeNull();
  });

  it('does not prune remote history when the push failed', async () => {
    const a = await makeDevice(remote);
    await createOn(a);
    remote.failNextPush();
    expect(await a.engine.syncNow()).toBe('failed');
    expect(remote.count('pruneHistory')).toBe(0);
    expect(await a.engine.syncNow()).toBe('ok');
    expect(remote.count('pruneHistory')).toBe(1);
  });
});

describe('SyncEngine.schedulePush and reset', () => {
  it('debounces local changes into one run 2 s after the last', async () => {
    jest.useFakeTimers();
    const a = await makeDevice(remote);
    a.engine.schedulePush();
    await jest.advanceTimersByTimeAsync(1500);
    a.engine.schedulePush();
    await jest.advanceTimersByTimeAsync(1999);
    expect(remote.count('pull')).toBe(0);
    await jest.advanceTimersByTimeAsync(1);
    expect(remote.count('pull')).toBe(1);
  });

  it('backs off after failures, doubling up to 5 minutes, and resets on success', async () => {
    jest.useFakeTimers();
    const a = await makeDevice(remote);
    await createOn(a);

    remote.failNextPush();
    expect(await a.engine.syncNow()).toBe('failed');
    a.engine.schedulePush();
    await jest.advanceTimersByTimeAsync(3999);
    expect(remote.count('pull')).toBe(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(remote.count('pull')).toBe(2);
    expect(getSyncState().phase).toBe('idle');

    a.engine.schedulePush();
    await jest.advanceTimersByTimeAsync(2000);
    expect(remote.count('pull')).toBe(3);

    // Failure streaks cap at 300 s.
    for (let i = 0; i < 10; i++) {
      remote.failNextPush();
      await createOn(a);
      await a.engine.syncNow();
    }
    const pulls = remote.count('pull');
    a.engine.schedulePush();
    await jest.advanceTimersByTimeAsync(299_999);
    expect(remote.count('pull')).toBe(pulls);
    await jest.advanceTimersByTimeAsync(1);
    expect(remote.count('pull')).toBe(pulls + 1);
  });

  it('syncNow runs at once even during a backoff', async () => {
    const a = await makeDevice(remote);
    await createOn(a);
    remote.failNextPush();
    await a.engine.syncNow();
    expect(await a.engine.syncNow()).toBe('ok');
  });

  it('reset clears the account, cancels a pending push, keeps the outbox and turns status off', async () => {
    jest.useFakeTimers();
    const a = await makeDevice(remote);
    await createOn(a);
    await a.engine.syncNow();
    await createOn(a, { title: 'Unsynced' });
    const queued = await a.repo.outboxSize();

    a.engine.schedulePush();
    a.engine.reset();
    await jest.advanceTimersByTimeAsync(10_000);

    expect(remote.count('pull')).toBe(1);
    expect(a.meta.value).toEqual({ uid: null, cursor: 0, notesCursor: 0, lastSyncAt: null, lastPruneAt: null });
    expect(getSyncState()).toEqual({ phase: 'off', lastSyncAt: null });
    expect(await a.repo.outboxSize()).toBe(queued);
  });

  it('a push failing after a reset (sign-out) is a cancelled run, not a failure', async () => {
    const capture = jest.spyOn(telemetry, 'captureException');
    const a = await makeDevice(remote);
    await createOn(a);
    remote.failNextPush();
    remote.onPush = async () => {
      a.engine.reset();
    };
    expect(await a.engine.syncNow()).toBe('skipped');
    expect(capture).not.toHaveBeenCalled();
    expect(a.onFailed).not.toHaveBeenCalled();
    expect(getSyncState().phase).toBe('off');
  });

  it('a push failing while account deletion suspends sync is a cancelled run, not a failure', async () => {
    const capture = jest.spyOn(telemetry, 'captureException');
    const a = await makeDevice(remote);
    await createOn(a);
    await createOn(a, { title: 'Second' });
    remote.failNextPush();
    let suspended!: Promise<void>;
    remote.onPush = async () => {
      remote.onPush = null;
      suspended = a.engine.suspend();
    };
    expect(await a.engine.syncNow()).toBe('skipped');
    await suspended;
    expect(capture).not.toHaveBeenCalled();
    expect(a.onFailed).not.toHaveBeenCalled();
    expect(getSyncState().phase).not.toBe('error');

    a.engine.resume();
    expect(await a.engine.syncNow()).toBe('ok'); // no backoff was counted; the outbox is still there
    expect(await a.repo.outboxSize()).toBe(0);
  });

  it('a run cut short by reset does not restore the account or status', async () => {
    const a = await makeDevice(remote);
    await createOn(a);
    remote.onPush = async () => {
      a.engine.reset();
    };
    await a.engine.syncNow();
    expect(a.meta.value).toEqual({ uid: null, cursor: 0, notesCursor: 0, lastSyncAt: null, lastPruneAt: null });
    expect(getSyncState().phase).toBe('off');
  });
});
