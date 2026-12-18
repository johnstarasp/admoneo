import { makeCategory, makeNote, makeOccurrence, makeReminder } from '@test/support/fixtures';
import { createNodeDb } from '@test/support/node-db';
import type { TFunction } from 'i18next';

import { subscribe } from '@/data/changes';
import { migrate } from '@/data/db/migrations';
import { createSerialQueue } from '@/data/db/serial-queue';
import { subscribeRemoteNoteChanges } from '@/data/remote-note-changes';
import { NoteCategoryRepository } from '@/data/note-category-repository';
import { NoteRepository } from '@/data/note-repository';
import { OccurrenceRepository } from '@/data/occurrence-repository';
import { ReminderRepository } from '@/data/reminder-repository';
import { SyncRepository } from '@/data/sync-repository';
import type { NoteKind } from '@/domain/notes';
import type { AlertScheduler } from '@/services/alert-scheduler';
import { NoteService } from '@/services/note-service';
import { ReminderService } from '@/services/reminder-service';
import { telemetry } from '@/services/telemetry';

import el from '@/i18n/locales/el.json';
import en from '@/i18n/locales/en.json';

let mockSeq = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `uuid-${++mockSeq}` }));

const tFor = (dict: typeof en): TFunction =>
  ((key: string) => (dict.categories.defaults as Record<string, string>)[key.split('.').pop() as string]) as unknown as TFunction;

const setup = async () => {
  const db = createNodeDb();
  await migrate(db);
  let now = 1_000;
  const reminders = new ReminderRepository(db);
  const occurrences = new OccurrenceRepository(db);
  const scheduler: AlertScheduler = {
    isAlarmSupported: () => true,
    presentedOccurrenceIds: async () => [],
    apply: async () => undefined,
  };
  const queue = createSerialQueue();
  const reminderService = new ReminderService({ db, reminders, occurrences, scheduler, clock: () => ++now, queue });
  const unlinkNote = jest.fn((noteId: string) => reminderService.unlinkNote(noteId));
  const service = new NoteService({
    db,
    queue,
    notes: new NoteRepository(db),
    categories: new NoteCategoryRepository(db),
    unlinkNote,
    clock: () => ++now,
  });
  const changed = jest.fn();
  subscribe(changed);
  return { db, service, changed, reminders, occurrences, unlinkNote, reminderService };
};

const order = async (s: NoteService) => (await s.listNotes()).map((n) => n.id);
/** A blank note of this kind, stored the way Save stores a new note. */
const createEmpty = (s: NoteService, kind: NoteKind) =>
  s.createWith({ kind, title: '', body: '', items: [], categoryId: null });

describe('NoteService', () => {
  describe('createWith', () => {
    it('stores the title, body, items, kind and category in one write, first in My order', async () => {
      const { service, changed } = await setup();
      const older = await createEmpty(service, 'text');
      changed.mockClear();
      const upserts = jest.spyOn(NoteRepository.prototype, 'upsert');
      const items = [{ id: 'i1', text: 'Milk', done: false }];
      const note = await service.createWith({ kind: 'checklist', title: 'Shop', body: '', items, categoryId: 'work' });
      expect(upserts).toHaveBeenCalledTimes(1);
      upserts.mockRestore();
      expect(changed).toHaveBeenCalledTimes(1);
      const stored = (await service.getNote(note.id))!;
      expect(stored).toMatchObject({
        kind: 'checklist',
        title: 'Shop',
        body: '',
        items,
        categoryId: 'work',
        pinned: false,
        archived: false,
        deletedAt: null,
      });
      expect(await order(service)).toEqual([note.id, older.id]);
    });

    it('stores a text note with its body', async () => {
      const { service } = await setup();
      const note = await service.createWith({ kind: 'text', title: '', body: 'Eggs', items: [], categoryId: null });
      expect(await service.getNote(note.id)).toMatchObject({ kind: 'text', title: '', body: 'Eggs', items: [], categoryId: null });
    });
  });

  it('puts a new note first in manual order', async () => {
    const { service } = await setup();
    const a = await createEmpty(service, 'text');
    const b = await createEmpty(service, 'checklist');
    expect(b.kind).toBe('checklist');
    expect(await order(service)).toEqual([b.id, a.id]);
  });

  it('moves between two notes and renumbers after many inserts at the same spot', async () => {
    const { service } = await setup();
    const b = await createEmpty(service, 'text');
    const a = await createEmpty(service, 'text');
    let below = b.id;
    for (let i = 0; i < 30; i++) {
      const n = await createEmpty(service, 'text');
      await service.move(n.id, 'rest', a.id, below);
      below = n.id;
    }
    const notes = await service.listNotes();
    const positions = notes.map((n) => n.position);
    expect(new Set(positions).size).toBe(positions.length);
    const ids = notes.map((n) => n.id);
    expect(ids[0]).toBe(a.id);
    expect(ids[ids.length - 1]).toBe(b.id);
    expect(ids[1]).toBe(below);
  });

  it('archive unpins and keeps position; unarchive restores the order', async () => {
    const { service } = await setup();
    const a = await createEmpty(service, 'text');
    const b = await createEmpty(service, 'text');
    await service.pin(a.id, true);
    const before = await order(service);
    await service.archive(a.id, true);
    const archived = (await service.listNotes()).find((n) => n.id === a.id)!;
    expect(archived).toMatchObject({ archived: true, pinned: false, pinnedPosition: null, position: a.position });
    await service.archive(a.id, false);
    expect(await order(service)).toEqual(before);
    expect(before).toEqual([b.id, a.id]);
  });

  it('pins at the end of the pinned order and unpin clears the position', async () => {
    const { service } = await setup();
    const a = await createEmpty(service, 'text');
    const b = await createEmpty(service, 'text');
    await service.pin(a.id, true);
    await service.pin(b.id, true);
    const get = async (id: string) => (await service.listNotes()).find((n) => n.id === id)!;
    expect((await get(a.id)).pinnedPosition).toBe(1);
    expect((await get(b.id)).pinnedPosition).toBe(2);
    await service.move(b.id, 'pinned', null, a.id);
    expect((await get(b.id)).pinnedPosition!).toBeLessThan((await get(a.id)).pinnedPosition!);
    await service.pin(a.id, false);
    expect(await get(a.id)).toMatchObject({ pinned: false, pinnedPosition: null });
  });

  it('deleteCategory leaves notes with categoryId null', async () => {
    const { service } = await setup();
    await service.seedDefaults();
    const cat = await service.createCategory({ name: 'Trips', color: 'blue', icon: 'note' });
    const n = await createEmpty(service, 'text');
    await service.save(n.id, { title: 'x', categoryId: cat.id });
    await service.deleteCategory(cat.id);
    const notes = await service.listNotes();
    expect(notes).toHaveLength(1);
    expect(notes[0].categoryId).toBeNull();
    expect((await service.listCategories()).some((c) => c.id === cat.id)).toBe(false);
  });

  it('deleteIfEmpty removes a blank note and keeps one with a title', async () => {
    const { service } = await setup();
    const blank = await createEmpty(service, 'text');
    const titled = await createEmpty(service, 'text');
    await service.save(titled.id, { title: 'Hi' });
    expect(await service.deleteIfEmpty(blank.id)).toBe(true);
    expect(await service.deleteIfEmpty(titled.id)).toBe(false);
    expect(await order(service)).toEqual([titled.id]);
  });

  it('categoryNameTaken compares display names in the current language', async () => {
    const { service } = await setup();
    await service.seedDefaults();
    expect(await service.categoryNameTaken('groceries', tFor(en))).toBe(true);
    expect(await service.categoryNameTaken('ψώνια', tFor(el))).toBe(true);
    expect(await service.categoryNameTaken('ψώνια', tFor(en))).toBe(false);
    expect(await service.categoryNameTaken('groceries', tFor(en), 'default-groceries')).toBe(false);
    const c = await service.createCategory({ name: 'Trips', color: 'blue', icon: 'note' });
    await service.updateCategory('default-work', { name: 'Job' });
    expect(await service.categoryNameTaken(' trips ', tFor(en))).toBe(true);
    expect(await service.categoryNameTaken('job', tFor(en))).toBe(true);
    await service.deleteCategory(c.id);
    expect(await service.categoryNameTaken('trips', tFor(en))).toBe(false);
  });

  it('orders categories and moves them', async () => {
    const { service } = await setup();
    await service.seedDefaults();
    await service.moveCategory('default-ideas', null, 'default-general');
    expect((await service.listCategories())[0].id).toBe('default-ideas');
  });

  it('notifies once per write', async () => {
    const { service, changed } = await setup();
    const n = await createEmpty(service, 'text');
    expect(changed).toHaveBeenCalledTimes(1);
    const other = await createEmpty(service, 'text');
    changed.mockClear();
    await service.save(n.id, { title: 'a' });
    await service.pin(n.id, true);
    await service.archive(n.id, true);
    await service.move(other.id, 'rest', null, n.id);
    await service.deleteIfEmpty(other.id);
    await service.remove(n.id);
    expect(changed).toHaveBeenCalledTimes(6);
    changed.mockClear();
    const c = await service.createCategory({ name: 'A', color: 'red', icon: 'note' });
    await service.deleteCategory(c.id);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it('save round-trips checklist items', async () => {
    const { service } = await setup();
    const n = await createEmpty(service, 'checklist');
    const items = [
      { id: 'i1', text: 'Milk', done: false },
      { id: 'i2', text: 'Γάλα', done: true },
    ];
    await service.save(n.id, { items });
    expect((await service.getNote(n.id))?.items).toEqual(items);
  });

  it('setKind converts text to a checklist and back without losing text', async () => {
    const { service } = await setup();
    const n = await createEmpty(service, 'text');
    await service.save(n.id, { body: 'Milk\n\n• Eggs\n- Ψωμί' });
    await service.setKind(n.id, 'checklist');
    const list = (await service.getNote(n.id))!;
    expect(list.kind).toBe('checklist');
    expect(list.body).toBe('');
    expect(list.items.map((i) => i.text)).toEqual(['Milk', 'Eggs', 'Ψωμί']);
    expect(list.items.every((i) => i.done === false && i.id !== '')).toBe(true);
    expect(new Set(list.items.map((i) => i.id)).size).toBe(3);
    await service.setKind(n.id, 'text');
    const text = (await service.getNote(n.id))!;
    expect(text).toMatchObject({ kind: 'text', body: 'Milk\nEggs\nΨωμί', items: [] });
  });

  it('setKind returns ok after converting', async () => {
    const { service } = await setup();
    const n = await createEmpty(service, 'text');
    await service.save(n.id, { body: 'a' });
    expect(await service.setKind(n.id, 'checklist')).toBe('ok');
  });

  it('setKind keeps a long paragraph whole by splitting it into items', async () => {
    const { service } = await setup();
    const n = await createEmpty(service, 'text');
    const line = Array.from({ length: 200 }, (_, i) => `word${i}`).join(' ');
    await service.save(n.id, { body: line });
    await service.setKind(n.id, 'checklist');
    const list = (await service.getNote(n.id))!;
    expect(list.items.length).toBeGreaterThan(1);
    expect(list.items.map((i) => i.text).join(' ')).toBe(line);
  });

  it('setKind refuses text too long for a checklist and leaves the note unchanged', async () => {
    const { service } = await setup();
    const n = await createEmpty(service, 'text');
    await service.save(n.id, { body: Array.from({ length: 501 }, (_, i) => `l${i}`).join('\n') });
    const before = await service.getNote(n.id);
    expect(await service.setKind(n.id, 'checklist')).toBe('tooLong');
    expect(await service.getNote(n.id)).toEqual(before);
  });

  it('setKind to the same kind changes nothing', async () => {
    const { service } = await setup();
    const n = await createEmpty(service, 'text');
    await service.save(n.id, { body: 'a' });
    const before = await service.getNote(n.id);
    await service.setKind(n.id, 'text');
    expect(await service.getNote(n.id)).toEqual(before);
  });

  it('getNote returns null for a missing or removed note', async () => {
    const { service } = await setup();
    const n = await createEmpty(service, 'text');
    expect((await service.getNote(n.id))?.id).toBe(n.id);
    await service.remove(n.id);
    expect(await service.getNote(n.id)).toBeNull();
    expect(await service.getNote('nope')).toBeNull();
  });

  it('remove clears the link but leaves the reminder active with its pending occurrence untouched', async () => {
    const { service, reminders, occurrences } = await setup();
    const n = await createEmpty(service, 'text');
    await reminders.upsert(makeReminder({ id: 'r1', noteId: n.id }));
    await reminders.upsert(makeReminder({ id: 'r2', noteId: 'other' }));
    const pending = makeOccurrence({ id: 'o1', reminderId: 'r1' });
    await occurrences.upsertMany([pending]);
    await service.remove(n.id);
    expect(await reminders.get('r1')).toEqual(makeReminder({ id: 'r1' }));
    expect((await reminders.get('r2'))?.noteId).toBe('other');
    expect(await occurrences.listForReminder('r1')).toEqual([pending]);
  });

  it('remove queues the note tombstone but unlinks reminders locally only: updated_at kept, flag reset; later edits still queue', async () => {
    const { db, service, reminders } = await setup();
    const sync = new SyncRepository(db);
    const n = await createEmpty(service, 'text');
    await reminders.upsert(makeReminder({ id: 'r1', noteId: n.id, updatedAt: 5 }));
    await sync.ack(await sync.pendingOutbox(100));
    await service.remove(n.id);
    expect(await service.getNote(n.id)).toBeNull();
    expect(await reminders.get('r1')).toMatchObject({ noteId: null, updatedAt: 5 });
    expect((await sync.pendingOutbox(100)).map(({ kind, id }) => `${kind}:${id}`)).toEqual([`note:${n.id}`]);
    await sync.ack(await sync.pendingOutbox(100));
    const flag = await db.getFirstAsync<{ applying_remote: number }>('SELECT applying_remote FROM sync_flags WHERE id = 1');
    expect(flag?.applying_remote).toBe(0);
    await reminders.upsert(makeReminder({ id: 'r1', title: 'Edited', updatedAt: 6 }));
    expect((await sync.pendingOutbox(100)).map((e) => e.id)).toEqual(['r1']);
  });

  it('remove tombstones the note first, then unlinks its reminders', async () => {
    const { service, unlinkNote } = await setup();
    const n = await createEmpty(service, 'text');
    let goneAtUnlink: boolean | null = null;
    unlinkNote.mockImplementationOnce(async () => {
      goneAtUnlink = (await service.listNotes()).every((x) => x.id !== n.id);
    });
    await service.remove(n.id);
    expect(unlinkNote).toHaveBeenCalledWith(n.id);
    expect(goneAtUnlink).toBe(true);
  });

  it('a failed unlink still leaves the note deleted and is reported', async () => {
    const { service, reminders, unlinkNote } = await setup();
    const capture = jest.spyOn(telemetry, 'captureException').mockImplementation(() => undefined);
    const n = await createEmpty(service, 'text');
    await reminders.upsert(makeReminder({ id: 'r1', noteId: n.id }));
    unlinkNote.mockRejectedValueOnce(new Error('boom'));
    await service.remove(n.id);
    expect(await service.getNote(n.id)).toBeNull();
    expect(capture).toHaveBeenCalledWith(expect.any(Error), { op: 'notes.unlink' });
    capture.mockRestore();
  });

  it('deleteIfEmpty keeps a checklist with an item and removes one with blank items', async () => {
    const { service } = await setup();
    const full = await createEmpty(service, 'checklist');
    await service.save(full.id, { items: [{ id: 'i1', text: 'x', done: false }] });
    const blank = await createEmpty(service, 'checklist');
    await service.save(blank.id, { items: [{ id: 'i2', text: '  ', done: false }] });
    expect(await service.deleteIfEmpty(full.id)).toBe(false);
    expect(await service.deleteIfEmpty(blank.id)).toBe(true);
  });

  describe('sync clocks: each change moves only its own group\'s clock', () => {
    it('a My-order move and a renumber never touch the content clock', async () => {
      const { service } = await setup();
      const a = await createEmpty(service, 'text');
      const b = await createEmpty(service, 'text');
      await service.move(a.id, 'rest', null, b.id);
      const moved = (await service.getNote(a.id))!;
      expect(moved.updatedAt).toBe(a.updatedAt);
      expect(moved.positionUpdatedAt).toBeGreaterThan(a.positionUpdatedAt);
      expect(moved.pinUpdatedAt).toBe(a.pinUpdatedAt);
    });

    it('a pinned move and pin/unpin move only the pin clock; archive moves content and pin', async () => {
      const { service } = await setup();
      const a = await createEmpty(service, 'text');
      await service.pin(a.id, true);
      const pinned = (await service.getNote(a.id))!;
      expect(pinned).toMatchObject({ updatedAt: a.updatedAt, positionUpdatedAt: a.positionUpdatedAt });
      expect(pinned.pinUpdatedAt).toBeGreaterThan(a.pinUpdatedAt);
      await service.archive(a.id, true);
      const archived = (await service.getNote(a.id))!;
      expect(archived.updatedAt).toBeGreaterThan(a.updatedAt);
      expect(archived.pinUpdatedAt).toBeGreaterThan(pinned.pinUpdatedAt);
      expect(archived.positionUpdatedAt).toBe(a.positionUpdatedAt);
    });

    it('a text save moves only the content clock', async () => {
      const { service } = await setup();
      const a = await createEmpty(service, 'text');
      await service.save(a.id, { title: 'x' });
      const saved = (await service.getNote(a.id))!;
      expect(saved.updatedAt).toBeGreaterThan(a.updatedAt);
      expect(saved).toMatchObject({ positionUpdatedAt: a.positionUpdatedAt, pinUpdatedAt: a.pinUpdatedAt });
    });

    it('moving a category (renumber included) moves only its order clock', async () => {
      const { service } = await setup();
      await service.seedDefaults();
      for (let i = 0; i < 60; i++) await service.moveCategory('default-ideas', 'default-general', 'default-groceries');
      const all = await service.listCategories();
      expect(all.map((c) => c.id).slice(0, 2)).toEqual(['default-general', 'default-ideas']);
      expect(all.every((c) => c.updatedAt === 0)).toBe(true);
      expect(all.some((c) => c.positionUpdatedAt > 0)).toBe(true);
    });
  });

  it('shares one write queue with ReminderService: concurrent transactions never nest', async () => {
    const { service, reminderService } = await setup();
    const c = await service.createCategory({ name: 'A', color: 'red', icon: 'note' });
    const draft = {
      title: 'Call',
      note: null,
      alertMode: 'notification' as const,
      schedule: { type: 'once' as const, dueAt: 10_000_000 },
      snoozeMinutes: 10 as const,
    };
    const results = await Promise.allSettled([
      reminderService.create(draft),
      service.deleteCategory(c.id),
      reminderService.create(draft),
      createEmpty(service, 'text'),
    ]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled', 'fulfilled', 'fulfilled']);
  });

  describe('applyRemote', () => {
    it('stores remote notes and categories in chunks, notifies once and tells the editor what changed', async () => {
      const { service, changed } = await setup();
      const local = await service.createWith({ kind: 'text', title: 'Mine', body: '', items: [], categoryId: null });
      const heard: { changed: string[]; deleted: string[] }[] = [];
      const unsubscribe = subscribeRemoteNoteChanges((e) => heard.push(e));
      changed.mockClear();
      const remote = Array.from({ length: 250 }, (_, i) => makeNote({ id: `r${i}`, title: `Remote ${i}`, position: i + 10 }));
      const deleted = makeNote({ id: local.id, title: '', deletedAt: local.updatedAt + 1, updatedAt: local.updatedAt + 1 });
      const applied = await service.applyRemote({ notes: [...remote, deleted], categories: [makeCategory({ id: 'c9' })] });
      unsubscribe();
      expect(applied).toBe(252);
      expect(changed).toHaveBeenCalledTimes(1);
      expect((await service.listNotes()).length).toBe(250);
      expect(await service.getNote(local.id)).toBeNull();
      expect(heard).toHaveLength(1);
      expect(heard[0].deleted).toEqual([local.id]);
      expect(heard[0].changed).toHaveLength(251);
    });

    it('a pull that changes nothing does not notify', async () => {
      const { service, changed } = await setup();
      await service.applyRemote({ notes: [makeNote({ id: 'x' })], categories: [] });
      changed.mockClear();
      expect(await service.applyRemote({ notes: [makeNote({ id: 'x' })], categories: [] })).toBe(0);
      expect(changed).not.toHaveBeenCalled();
    });
  });
});

describe('NoteService bulk (Many)', () => {
  it('removeMany tombstones all and unlinks each', async () => {
    const { service, unlinkNote, changed } = await setup();
    const a = await createEmpty(service, 'text');
    const b = await createEmpty(service, 'text');
    const c = await createEmpty(service, 'text');
    changed.mockClear();
    await service.removeMany([a.id, b.id]);
    expect(await order(service)).toEqual([c.id]);
    expect(unlinkNote).toHaveBeenCalledWith(a.id);
    expect(unlinkNote).toHaveBeenCalledWith(b.id);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('setPinnedMany pins unpinned ones in order and returns only changed ids', async () => {
    const { service } = await setup();
    const already = await createEmpty(service, 'text');
    await service.pin(already.id, true);
    const archived = await createEmpty(service, 'text');
    await service.archive(archived.id, true);
    const x = await createEmpty(service, 'text');
    const y = await createEmpty(service, 'text');
    const changed = await service.setPinnedMany([already.id, archived.id, y.id, x.id], true);
    expect(changed).toEqual([y.id, x.id]);
    const notes = await service.listNotes();
    const get = (id: string) => notes.find((n) => n.id === id)!;
    expect(get(archived.id).pinned).toBe(false);
    expect(get(y.id).pinnedPosition!).toBeGreaterThan(get(already.id).pinnedPosition!);
    expect(get(x.id).pinnedPosition!).toBeGreaterThan(get(y.id).pinnedPosition!);
  });

  it('setPinnedMany(changed, false) undoes it', async () => {
    const { service } = await setup();
    const a = await createEmpty(service, 'text');
    const b = await createEmpty(service, 'text');
    const changed = await service.setPinnedMany([a.id, b.id], true);
    expect(await service.setPinnedMany(changed, false)).toEqual(changed);
    expect((await service.listNotes()).every((n) => !n.pinned && n.pinnedPosition === null)).toBe(true);
  });
});
