import { makeOccurrence, makeReminder } from '@test/support/fixtures';
import { createNodeDb } from '@test/support/node-db';
import type { TFunction } from 'i18next';

import { subscribe } from '@/data/changes';
import { migrate } from '@/data/db/migrations';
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
  const reminderService = new ReminderService({ db, reminders, occurrences, scheduler, clock: () => ++now });
  const unlinkNote = jest.fn((noteId: string) => reminderService.unlinkNote(noteId));
  const service = new NoteService({
    db,
    notes: new NoteRepository(db),
    categories: new NoteCategoryRepository(db),
    unlinkNote,
    clock: () => ++now,
  });
  const changed = jest.fn();
  subscribe(changed);
  return { db, service, changed, reminders, occurrences, unlinkNote };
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

  it('remove unlinks locally only: no outbox entry, updated_at kept, flag reset; later edits still queue', async () => {
    const { db, service, reminders } = await setup();
    const sync = new SyncRepository(db);
    const n = await createEmpty(service, 'text');
    await reminders.upsert(makeReminder({ id: 'r1', noteId: n.id, updatedAt: 5 }));
    await sync.ack(await sync.pendingOutbox(100));
    await service.remove(n.id);
    expect(await service.getNote(n.id)).toBeNull();
    expect(await reminders.get('r1')).toMatchObject({ noteId: null, updatedAt: 5 });
    expect(await sync.pendingOutbox(100)).toEqual([]);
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
});
