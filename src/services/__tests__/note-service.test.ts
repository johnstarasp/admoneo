import { createNodeDb } from '@test/support/node-db';
import type { TFunction } from 'i18next';

import { subscribe } from '@/data/changes';
import { migrate } from '@/data/db/migrations';
import { NoteCategoryRepository } from '@/data/note-category-repository';
import { NoteRepository } from '@/data/note-repository';
import { NoteService } from '@/services/note-service';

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
  const service = new NoteService({
    db,
    notes: new NoteRepository(db),
    categories: new NoteCategoryRepository(db),
    clock: () => ++now,
  });
  const changed = jest.fn();
  subscribe(changed);
  return { service, changed };
};

const order = async (s: NoteService) => (await s.listNotes()).map((n) => n.id);

describe('NoteService', () => {
  it('puts a new note first in manual order', async () => {
    const { service } = await setup();
    const a = await service.create('text');
    const b = await service.create('checklist');
    expect(b.kind).toBe('checklist');
    expect(await order(service)).toEqual([b.id, a.id]);
  });

  it('moves between two notes and renumbers after many inserts at the same spot', async () => {
    const { service } = await setup();
    const b = await service.create('text');
    const a = await service.create('text');
    let below = b.id;
    for (let i = 0; i < 30; i++) {
      const n = await service.create('text');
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
    const a = await service.create('text');
    const b = await service.create('text');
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
    const a = await service.create('text');
    const b = await service.create('text');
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
    const n = await service.create('text');
    await service.save(n.id, { title: 'x', categoryId: cat.id });
    await service.deleteCategory(cat.id);
    const notes = await service.listNotes();
    expect(notes).toHaveLength(1);
    expect(notes[0].categoryId).toBeNull();
    expect((await service.listCategories()).some((c) => c.id === cat.id)).toBe(false);
  });

  it('deleteIfEmpty removes a blank note and keeps one with a title', async () => {
    const { service } = await setup();
    const blank = await service.create('text');
    const titled = await service.create('text');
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
    const n = await service.create('text');
    expect(changed).toHaveBeenCalledTimes(1);
    const other = await service.create('text');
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
});
