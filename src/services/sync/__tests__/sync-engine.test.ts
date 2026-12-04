import Storage from 'expo-sqlite/kv-store';
import { FakeRemoteStore } from '@test/support/fake-remote-store';
import { createNodeDb } from '@test/support/node-db';

import { migrate } from '@/data/db/migrations';
import { OccurrenceRepository } from '@/data/occurrence-repository';
import { ReminderRepository } from '@/data/reminder-repository';
import { SyncRepository } from '@/data/sync-repository';
import type { PlannedAlert } from '@/domain/alert-plan';
import { occurrenceId } from '@/domain/ids';
import type { AlertScheduler } from '@/services/alert-scheduler';
import { type ReminderDraft, ReminderService } from '@/services/reminder-service';
import { SyncEngine, type SyncMetaStore } from '@/services/sync/sync-engine';
import { getSyncState, loadSyncMeta, setSyncState, type SyncMeta } from '@/services/sync/sync-status';
import { telemetry } from '@/services/telemetry';

let mockSeq = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `uuid-${++mockSeq}` }));

const MIN = 60_000;
const HOUR = 3_600_000;
// Thu 3 Dec 2026, 08:00 Europe/Athens
const T0 = new Date(2026, 11, 3, 8, 0).getTime();
const UID = 'user-1';

class RecordingScheduler implements AlertScheduler {
  plans: PlannedAlert[][] = [];
  dismissals: ReadonlySet<string>[] = [];
  presented: string[] = [];
  isAlarmSupported(): boolean {
    return true;
  }
  async presentedOccurrenceIds(): Promise<string[]> {
    return this.presented;
  }
  async apply(plan: PlannedAlert[], dismissIds: ReadonlySet<string>): Promise<void> {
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
    value: { uid: null, cursor: 0, lastSyncAt: null },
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
  d.service = new ReminderService({
    db,
    reminders: new ReminderRepository(db),
    occurrences: new OccurrenceRepository(db),
    scheduler,
    clock: () => d.now,
  });
  d.engine = new SyncEngine({
    service: d.service,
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
    expect(a.meta.value).toEqual({ uid: UID, cursor: 0, lastSyncAt: T0 });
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
    expect(a.meta.value).toEqual({ uid: null, cursor: 0, lastSyncAt: null });
    expect(getSyncState()).toEqual({ phase: 'off', lastSyncAt: null });
    expect(await a.repo.outboxSize()).toBe(queued);
  });

  it('a run cut short by reset does not restore the account or status', async () => {
    const a = await makeDevice(remote);
    await createOn(a);
    remote.onPush = async () => {
      a.engine.reset();
    };
    await a.engine.syncNow();
    expect(a.meta.value).toEqual({ uid: null, cursor: 0, lastSyncAt: null });
    expect(getSyncState().phase).toBe('off');
  });
});
