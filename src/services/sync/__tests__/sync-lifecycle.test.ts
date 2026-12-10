import Storage from 'expo-sqlite/kv-store';
import { FakeRemoteStore } from '@test/support/fake-remote-store';
import { createNodeDb } from '@test/support/node-db';

import { notifyChanged } from '@/data/changes';
import { migrate } from '@/data/db/migrations';
import { OccurrenceRepository } from '@/data/occurrence-repository';
import { ReminderRepository } from '@/data/reminder-repository';
import { SyncRepository } from '@/data/sync-repository';
import type { AlertScheduler } from '@/services/alert-scheduler';
import type { AuthService, DeleteResult } from '@/services/auth/auth-service';
import { ReminderService } from '@/services/reminder-service';

import { SyncEngine, type SyncMetaStore } from '../sync-engine';
import { deleteAccountSafely, startSyncLifecycle, type ResumeSource } from '../sync-lifecycle';
import { setSyncState, type SyncMeta } from '../sync-status';

/** Lifecycle tests sync reminders only. */
const NO_NOTES = { applyRemote: async () => 0 };

let mockSeq = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `uuid-${++mockSeq}` }));

const T0 = new Date(2026, 11, 3, 8, 0).getTime();
const HOUR = 3_600_000;
const FLAG = 'account.deleting';

class FakeAuth {
  user: string | null;
  private listeners = new Set<() => void>();
  deleteResult: DeleteResult = 'deleted';
  deleteCalls = 0;
  onDelete: (() => void) | null = null;
  constructor(user: string | null) {
    this.user = user;
  }
  setUser(user: string | null): void {
    this.user = user;
    for (const l of [...this.listeners]) l();
  }
  get listenerCount(): number {
    return this.listeners.size;
  }
  asService(): AuthService {
    return {
      current: () => (this.user ? { provider: 'google' } : null),
      uid: () => this.user,
      subscribe: (l) => {
        this.listeners.add(l);
        return () => void this.listeners.delete(l);
      },
      isAppleAvailable: async () => false,
      signIn: async () => 'signedIn',
      signOut: async () => undefined,
      deleteAccount: async () => {
        this.deleteCalls += 1;
        this.onDelete?.();
        return this.deleteResult;
      },
    };
  }
}

class FakeResume implements ResumeSource {
  listeners = new Set<() => void>();
  onResume(l: () => void) {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  }
  fire() {
    for (const l of [...this.listeners]) l();
  }
}

const scheduler: AlertScheduler = {
  isAlarmSupported: () => true,
  presentedOccurrenceIds: async () => [],
  apply: async () => undefined,
};

async function setup(user: string | null) {
  const db = createNodeDb();
  await migrate(db);
  const remote = new FakeRemoteStore();
  const auth = new FakeAuth(user);
  const meta: SyncMetaStore & { value: SyncMeta } = {
    value: { uid: null, cursor: 0, notesCursor: 0, lastSyncAt: null, lastPruneAt: null },
    load() {
      return this.value;
    },
    save(m) {
      this.value = m;
    },
  };
  const service = new ReminderService({
    db,
    reminders: new ReminderRepository(db),
    occurrences: new OccurrenceRepository(db),
    scheduler,
    clock: () => T0,
  });
  const engine = new SyncEngine({
    service,
    notes: NO_NOTES,
    repo: new SyncRepository(db),
    remote,
    clock: () => T0,
    currentUid: () => auth.user,
    meta,
  });
  const resume = new FakeResume();
  const authService = auth.asService();
  return { db, remote, auth, authService, meta, service, engine, resume };
}

/** Lets real async work (SQLite on the node db) finish while timers are faked. */
const settle = async (ms = 0) => {
  await jest.advanceTimersByTimeAsync(ms);
  for (let i = 0; i < 20; i++) await jest.advanceTimersByTimeAsync(0);
};

async function createReminder(service: ReminderService) {
  const res = await service.create({
    title: 'Pill',
    note: null,
    alertMode: 'alarm',
    schedule: { type: 'once', dueAt: T0 + HOUR },
    snoozeMinutes: 10,
  });
  if (!res.ok) throw new Error('create failed');
  return res.value;
}

beforeEach(() => {
  Storage.clear();
  setSyncState({ phase: 'off', lastSyncAt: null });
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('startSyncLifecycle', () => {
  it('signed out: start, resume and local changes make no remote call', async () => {
    const t = await setup(null);
    const stop = startSyncLifecycle({ engine: t.engine, auth: t.authService, appState: t.resume });
    t.resume.fire();
    notifyChanged();
    await settle(10_000);
    expect(t.remote.calls).toEqual([]);
    stop();
  });

  it('signed in at start: syncs once', async () => {
    const t = await setup('u1');
    const stop = startSyncLifecycle({ engine: t.engine, auth: t.authService, appState: t.resume });
    await settle();
    expect(t.remote.calls.filter((c) => c.op === 'pull')).toHaveLength(1);
    stop();
  });

  it('signing in triggers one sync', async () => {
    const t = await setup(null);
    const stop = startSyncLifecycle({ engine: t.engine, auth: t.authService, appState: t.resume });
    t.auth.setUser('u1');
    await settle();
    expect(t.remote.calls.filter((c) => c.op === 'pull')).toHaveLength(1);
    stop();
  });

  it('three quick local changes cause exactly one push after 2 s', async () => {
    const t = await setup('u1');
    const stop = startSyncLifecycle({ engine: t.engine, auth: t.authService, appState: t.resume });
    await settle();
    t.remote.calls.length = 0;
    const r = await createReminder(t.service); // notifies once
    notifyChanged();
    notifyChanged();
    await settle(1999);
    expect(t.remote.calls).toEqual([]);
    await settle(2);
    expect(t.remote.calls.filter((c) => c.op === 'pull')).toHaveLength(1);
    expect(t.remote.calls.filter((c) => c.op === 'push')).toHaveLength(1);
    expect(t.remote.reminder('u1', r.id)?.title).toBe('Pill');
    stop();
  });

  it('a resume from the background syncs', async () => {
    const t = await setup('u1');
    const stop = startSyncLifecycle({ engine: t.engine, auth: t.authService, appState: t.resume });
    await settle();
    t.remote.calls.length = 0;
    t.resume.fire();
    await settle();
    expect(t.remote.calls.filter((c) => c.op === 'pull')).toHaveLength(1);
    stop();
  });

  it('sign-out resets the engine (local data kept) and later changes push nothing', async () => {
    const t = await setup('u1');
    const stop = startSyncLifecycle({ engine: t.engine, auth: t.authService, appState: t.resume });
    const r = await createReminder(t.service);
    await settle(2000);
    expect(t.meta.value.uid).toBe('u1');
    t.remote.calls.length = 0;

    t.auth.setUser(null);
    expect(t.meta.value).toEqual({ uid: null, cursor: 0, notesCursor: 0, lastSyncAt: null, lastPruneAt: null });
    notifyChanged();
    t.resume.fire();
    await settle(10_000);
    expect(t.remote.calls).toEqual([]);
    expect((await t.service.get(r.id))?.title).toBe('Pill');
    stop();
  });

  it('a sync that only pulls does not schedule another sync, endlessly', async () => {
    const a = await setup('u1');
    // Device A uploads, then device B (same remote) signs in and pulls the doc.
    const aLife = startSyncLifecycle({ engine: a.engine, auth: a.authService, appState: a.resume });
    await createReminder(a.service);
    await settle(2000);
    aLife();

    const b = await setup('u1');
    const bEngine = new SyncEngine({
      service: b.service,
      notes: NO_NOTES,
      repo: new SyncRepository(b.db),
      remote: a.remote,
      clock: () => T0,
      currentUid: () => b.auth.user,
      meta: b.meta,
    });
    const stop = startSyncLifecycle({ engine: bEngine, auth: b.authService, appState: b.resume });
    await settle(60_000);
    const pulls = a.remote.calls.filter((c) => c.op === 'pull' && c.uid === 'u1').length;
    await settle(60_000);
    expect(a.remote.calls.filter((c) => c.op === 'pull' && c.uid === 'u1').length).toBe(pulls);
    expect(pulls).toBeLessThanOrEqual(4); // A's two runs plus B's first and at most one follow-up
    stop();
  });

  it('cleanup removes every listener', async () => {
    const t = await setup('u1');
    const stop = startSyncLifecycle({ engine: t.engine, auth: t.authService, appState: t.resume });
    await settle();
    stop();
    t.remote.calls.length = 0;
    t.auth.setUser(null);
    t.auth.setUser('u1');
    t.resume.fire();
    notifyChanged();
    await settle(10_000);
    expect(t.auth.listenerCount).toBe(0);
    expect(t.resume.listeners.size).toBe(0);
    expect(t.remote.calls).toEqual([]);
  });

  it('startup after an interrupted deletion: resets, re-uploads the acked rows, clears the flag', async () => {
    const t = await setup('u1');
    const r = await createReminder(t.service);
    await t.engine.syncNow(); // acked: only a reset re-queues it
    await t.remote.deleteAll('u1'); // the interrupted deletion's wipe
    t.remote.calls.length = 0;
    Storage.setItemSync(FLAG, '1');
    const stop = startSyncLifecycle({ engine: t.engine, auth: t.authService, appState: t.resume });
    await settle();
    expect(t.remote.calls).toEqual([]); // waits for the first auth callback
    expect(Storage.getItemSync(FLAG)).toBe('1');
    t.auth.setUser('u1');
    await settle();
    expect(t.remote.reminder('u1', r.id)?.title).toBe('Pill');
    expect(Storage.getItemSync(FLAG)).toBeNull();
    stop();
  });

  it('startup recovery waits for auth: currentUser null at first, the first callback delivers the user', async () => {
    const t = await setup(null);
    const r = await createReminder(t.service);
    t.meta.value = { uid: 'u1', cursor: 0, notesCursor: 0, lastSyncAt: 1, lastPruneAt: null };
    await t.engine.syncNow(); // skipped, signed out
    Storage.setItemSync(FLAG, '1');
    const stop = startSyncLifecycle({ engine: t.engine, auth: t.authService, appState: t.resume });
    await settle();
    expect(Storage.getItemSync(FLAG)).toBe('1');
    t.auth.setUser('u1');
    await settle();
    expect(t.remote.reminder('u1', r.id)?.title).toBe('Pill');
    expect(Storage.getItemSync(FLAG)).toBeNull();
    stop();
  });

  it('startup with the flag but no user only clears it', async () => {
    const t = await setup(null);
    Storage.setItemSync(FLAG, '1');
    const stop = startSyncLifecycle({ engine: t.engine, auth: t.authService, appState: t.resume });
    t.auth.setUser(null); // the first auth callback: no user
    await settle();
    expect(t.remote.calls).toEqual([]);
    expect(Storage.getItemSync(FLAG)).toBeNull();
    stop();
  });
});

describe('deleteAccountSafely', () => {
  it('deleted: flag set during the call, engine reset, flag cleared', async () => {
    const t = await setup('u1');
    t.meta.value = { uid: 'u1', cursor: 5, notesCursor: 0, lastSyncAt: 1, lastPruneAt: null };
    let flagDuring: string | null = null;
    t.auth.onDelete = () => (flagDuring = Storage.getItemSync(FLAG));
    const result = await deleteAccountSafely({ auth: t.authService, engine: t.engine, remote: t.remote });
    expect(result).toBe('deleted');
    expect(flagDuring).toBe('1');
    expect(t.meta.value).toEqual({ uid: null, cursor: 0, notesCursor: 0, lastSyncAt: null, lastPruneAt: null });
    expect(Storage.getItemSync(FLAG)).toBeNull();
  });

  it('failed: resets then re-syncs (re-uploading the wiped backup), flag cleared', async () => {
    const t = await setup('u1');
    const r = await createReminder(t.service);
    await t.engine.syncNow(); // acked: only a reset re-queues it
    await t.remote.deleteAll('u1');
    t.auth.deleteResult = 'failed';
    const result = await deleteAccountSafely({ auth: t.authService, engine: t.engine, remote: t.remote });
    expect(result).toBe('failed');
    expect(t.remote.reminder('u1', r.id)?.title).toBe('Pill');
    expect(t.meta.value.uid).toBe('u1');
    expect(Storage.getItemSync(FLAG)).toBeNull();
  });

  it('cancelled: nothing is reset or synced, flag cleared', async () => {
    const t = await setup('u1');
    t.meta.value = { uid: 'u1', cursor: 5, notesCursor: 0, lastSyncAt: 1, lastPruneAt: null };
    t.auth.deleteResult = 'cancelled';
    const result = await deleteAccountSafely({ auth: t.authService, engine: t.engine, remote: t.remote });
    expect(result).toBe('cancelled');
    expect(t.meta.value).toEqual({ uid: 'u1', cursor: 5, notesCursor: 0, lastSyncAt: 1, lastPruneAt: null });
    expect(t.remote.calls).toEqual([]);
    expect(Storage.getItemSync(FLAG)).toBeNull();
  });

  it('holds sync off during deletion: resume and local changes call no remote; a run in flight finishes before deleteAll', async () => {
    const t = await setup('u1');
    const stop = startSyncLifecycle({ engine: t.engine, auth: t.authService, appState: t.resume });
    await settle();
    await createReminder(t.service); // schedules a debounced push
    let releasePull: () => void = () => {};
    const realPull = t.remote.pull.bind(t.remote);
    t.remote.pull = async (uid, since, notesSince) => {
      await new Promise<void>((r) => (releasePull = r));
      return realPull(uid, since, notesSince);
    };
    t.remote.calls.length = 0;
    const inFlight = t.engine.syncNow();
    await settle();
    let done = false;
    t.auth.onDelete = () => {
      expect(done).toBe(true); // the run finished before auth.deleteAccount (hence deleteAll)
      t.resume.fire();
      notifyChanged();
    };
    const deleting = deleteAccountSafely({ auth: t.authService, engine: t.engine, remote: t.remote });
    await settle(5000);
    expect(done).toBe(false);
    releasePull();
    await inFlight;
    done = true;
    const during = t.remote.calls.length;
    await deleting;
    await settle(10_000);
    expect(t.remote.calls).toHaveLength(during); // nothing after the in-flight run: no resume/change/debounce sync
    stop();
  });

  it('a cancelled deletion resumes normal syncing', async () => {
    const t = await setup('u1');
    const stop = startSyncLifecycle({ engine: t.engine, auth: t.authService, appState: t.resume });
    await settle();
    t.auth.deleteResult = 'cancelled';
    await deleteAccountSafely({ auth: t.authService, engine: t.engine, remote: t.remote });
    t.remote.calls.length = 0;
    t.resume.fire();
    await settle();
    expect(t.remote.calls.filter((c) => c.op === 'pull')).toHaveLength(1);
    stop();
  });
});
