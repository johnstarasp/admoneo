import Storage from 'expo-sqlite/kv-store';
import { FakeRemoteStore } from '@test/support/fake-remote-store';
import { createNodeDb } from '@test/support/node-db';

import { migrate } from '@/data/db/migrations';
import { createSerialQueue } from '@/data/db/serial-queue';
import { NoteCategoryRepository } from '@/data/note-category-repository';
import { NoteRepository } from '@/data/note-repository';
import { OccurrenceRepository } from '@/data/occurrence-repository';
import { ReminderRepository } from '@/data/reminder-repository';
import { updateSettings } from '@/data/settings';
import { SyncRepository } from '@/data/sync-repository';
import type { AlertScheduler } from '@/services/alert-scheduler';
import { NoteService } from '@/services/note-service';
import { ReminderService } from '@/services/reminder-service';
import { PUSH_DEBOUNCE_MS, PUSH_MAX_WAIT_MS, SyncEngine, type SyncMetaStore } from '@/services/sync/sync-engine';
import { EMPTY_SYNC_META, getSyncState, loadSyncMeta, type SyncMeta } from '@/services/sync/sync-status';

let mockSeq = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `uuid-${++mockSeq}` }));

const T0 = new Date(2026, 11, 3, 8, 0).getTime();
const UID = 'user-1';

const scheduler: AlertScheduler = {
  isAlarmSupported: () => true,
  presentedOccurrenceIds: async () => [],
  apply: async () => undefined,
};

type Device = {
  notes: NoteService;
  service: ReminderService;
  reminders: ReminderRepository;
  repo: SyncRepository;
  engine: SyncEngine;
  meta: SyncMetaStore & { value: SyncMeta };
  now: number;
};

/** A phone: its own database and sync meta, the shared fake backup. Seeds the default categories like a launch. */
async function makeDevice(remote: FakeRemoteStore, now = T0): Promise<Device> {
  const db = createNodeDb();
  await migrate(db);
  const queue = createSerialQueue();
  const d = { now } as Device;
  d.reminders = new ReminderRepository(db);
  d.service = new ReminderService({
    db,
    reminders: d.reminders,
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
    unlinkNote: (id) => service.unlinkNote(id),
    clock: () => d.now,
  });
  d.repo = new SyncRepository(db);
  d.meta = {
    value: EMPTY_SYNC_META,
    load() {
      return this.value;
    },
    save(m) {
      this.value = m;
    },
  };
  d.engine = new SyncEngine({
    service: d.service,
    notes: d.notes,
    repo: d.repo,
    remote,
    clock: () => d.now,
    currentUid: () => UID,
    meta: d.meta,
  });
  await d.notes.seedDefaults();
  return d;
}

const text = (title: string, body = '') => ({ kind: 'text' as const, title, body, items: [], categoryId: null });
const titles = async (d: Device) => (await d.notes.listNotes()).map((n) => n.title).sort();

let remote: FakeRemoteStore;
beforeEach(() => {
  remote = new FakeRemoteStore();
  Storage.clear();
  updateSettings({ diagnosticsConsent: 'unknown' });
});

describe('notes backup and restore', () => {
  it('a new phone gets every note and category, and a rename made on the old phone survives its fresh defaults', async () => {
    const a = await makeDevice(remote);
    const trips = await a.notes.createCategory({ name: 'Trips', color: 'teal', icon: 'plane' });
    await a.notes.createWith({ ...text('Packing'), categoryId: trips.id });
    await a.notes.createWith({ kind: 'checklist', title: 'Shop', body: '', items: [{ id: 'i1', text: 'Milk', done: true }], categoryId: null });
    a.now += 1000;
    await a.notes.updateCategory('default-groceries', { name: 'Supermarket' });
    expect(await a.engine.syncNow()).toBe('ok');

    // Months later: a new phone, defaults seeded now (much later than the rename).
    const b = await makeDevice(remote, T0 + 90 * 86_400_000);
    expect(await b.engine.syncNow()).toBe('ok');
    expect(await titles(b)).toEqual(['Packing', 'Shop']);
    const shop = (await b.notes.listNotes()).find((n) => n.title === 'Shop')!;
    expect(shop.items).toEqual([{ id: 'i1', text: 'Milk', done: true }]);
    const names = (await b.notes.listCategories()).map((c) => c.name ?? c.defaultKey);
    expect(names).toEqual(expect.arrayContaining(['Trips', 'Supermarket']));
    // Nothing of b's fresh seed went back over a's rename.
    expect(remote.category(UID, 'default-groceries')?.name).toBe('Supermarket');
    expect(await b.repo.outboxSize()).toBe(0);
  });

  it('a reminder made from a note arrives linked on the other phone', async () => {
    const a = await makeDevice(remote);
    const note = await a.notes.createWith(text('Dentist'));
    const res = await a.service.create({
      title: 'Call dentist',
      note: null,
      alertMode: 'notification',
      schedule: { type: 'once', dueAt: T0 + 3_600_000 },
      snoozeMinutes: 10,
      noteId: note.id,
    });
    if (!res.ok) throw new Error('create failed');
    await a.engine.syncNow();
    const b = await makeDevice(remote);
    await b.engine.syncNow();
    expect((await b.service.loadNoteReminders(note.id)).map((r) => r.reminder.title)).toEqual(['Call dentist']);
  });
});

describe('conflicts', () => {
  it('a reorder on one phone and an edit on the other both survive, and the phones converge', async () => {
    const a = await makeDevice(remote);
    const x = await a.notes.createWith(text('X'));
    const y = await a.notes.createWith(text('Y'));
    await a.engine.syncNow();
    const b = await makeDevice(remote);
    await b.engine.syncNow();

    b.now += 10;
    await b.notes.save(x.id, { body: 'typed on b' });
    a.now += 20; // a's reorder is later than b's edit
    await a.notes.move(x.id, 'rest', null, y.id);

    await a.engine.syncNow();
    await b.engine.syncNow();
    await a.engine.syncNow();
    const onA = await a.notes.getNote(x.id);
    const onB = await b.notes.getNote(x.id);
    expect(onA).toMatchObject({ body: 'typed on b' });
    expect(onA?.position).toBe(onB?.position);
    expect(onB).toMatchObject({ body: 'typed on b' });
    expect((await a.notes.listNotes()).map((n) => n.id)).toEqual((await b.notes.listNotes()).map((n) => n.id));
    expect((await a.notes.listNotes())[0].id).toBe(x.id);
  });

  it('a deletion wins over a later edit on the other phone, and unlinks the reminders there', async () => {
    const a = await makeDevice(remote);
    const x = await a.notes.createWith(text('Secret plan'));
    await a.engine.syncNow();
    const b = await makeDevice(remote);
    await b.engine.syncNow();
    const res = await b.service.create({
      title: 'Do it',
      note: null,
      alertMode: 'notification',
      schedule: { type: 'once', dueAt: T0 + 3_600_000 },
      snoozeMinutes: 10,
      noteId: x.id,
    });
    if (!res.ok) throw new Error('create failed');

    a.now += 10;
    await a.notes.remove(x.id);
    b.now += 50;
    await b.notes.save(x.id, { title: 'Edited later' });
    await a.engine.syncNow();
    await b.engine.syncNow();
    await a.engine.syncNow();

    expect(await a.notes.getNote(x.id)).toBeNull();
    expect(await b.notes.getNote(x.id)).toBeNull();
    expect(await b.reminders.get(res.value.id)).toMatchObject({ noteId: null });
    // The backup keeps no text of the deleted note.
    expect(remote.raw(UID, 'notes', x.id)).toMatchObject({ title: '', body: '', items: [], deletedAt: expect.any(Number) });
  });
});

describe('upgrade and rules rollout', () => {
  it('an upgraded phone whose reminder cursor is already past the other phone\'s note push still pulls those notes', async () => {
    const a = await makeDevice(remote);
    await a.notes.createWith(text('Made on a'));
    await a.engine.syncNow();
    const b = await makeDevice(remote);
    // b synced reminders after a pushed its notes, on the old app: its stored meta has no notes cursor.
    Storage.setItemSync('sync.v1', JSON.stringify({ uid: UID, cursor: 10 ** 12, lastSyncAt: 1, lastPruneAt: T0 }));
    b.meta.value = loadSyncMeta();
    expect(b.meta.value).toMatchObject({ cursor: 10 ** 12, notesCursor: 0 });
    expect(await b.engine.syncNow()).toBe('ok');
    expect(await titles(b)).toEqual(['Made on a']);
  });

  it('before the rules are deployed, notes stay queued while reminders back up; once deployed they go', async () => {
    remote.deniedCollections.add('notes');
    const a = await makeDevice(remote);
    await a.notes.createWith(text('Waiting'));
    await a.service.create({
      title: 'Pay rent',
      note: null,
      alertMode: 'notification',
      schedule: { type: 'once', dueAt: T0 + 3_600_000 },
      snoozeMinutes: 10,
    });
    expect(await a.engine.syncNow()).toBe('failed');
    expect(getSyncState().phase).toBe('error');
    const pending = (await a.repo.pendingOutbox(100)).map((e) => e.kind);
    expect(pending).toEqual(['note']);

    remote.deniedCollections.delete('notes');
    a.now += 60_000;
    expect(await a.engine.syncNow()).toBe('ok');
    expect(await a.repo.outboxSize()).toBe(0);
    expect((await (await makeDevice(remote)).engine.syncNow())).toBe('ok');
  });
});

describe('push coalescing while typing', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('debounces 2 s, but a steady stream of saves is still pushed within the max wait', async () => {
    const a = await makeDevice(remote);
    const syncNow = jest.spyOn(a.engine, 'syncNow').mockResolvedValue('ok');
    for (let t = 0; t < PUSH_MAX_WAIT_MS + 5_000; t += 1_000) {
      a.engine.schedulePush();
      a.now += 1_000;
      jest.advanceTimersByTime(1_000);
    }
    expect(syncNow).toHaveBeenCalledTimes(1);
    syncNow.mockClear();
    a.engine.schedulePush();
    jest.advanceTimersByTime(PUSH_DEBOUNCE_MS - 1);
    expect(syncNow).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(syncNow).toHaveBeenCalledTimes(1);
  });
});
