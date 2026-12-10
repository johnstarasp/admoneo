import { createNodeDb } from '@test/support/node-db';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';
import { insertLegacyReminder } from '@test/support/legacy-reminder';

import { migrate, migrateTo } from '@/data/db/migrations';
import type { Db } from '@/data/db/types';
import { NoteCategoryRepository } from '@/data/note-category-repository';
import { NoteRepository } from '@/data/note-repository';
import { OccurrenceRepository } from '@/data/occurrence-repository';
import type { Note } from '@/domain/notes';

const makeNote = (over: Partial<Note> = {}): Note => ({
  id: 'n1',
  kind: 'checklist',
  title: 'Shopping',
  body: '',
  items: [
    { id: 'i1', text: 'Milk', done: false },
    { id: 'i2', text: 'Eggs', done: true },
  ],
  categoryId: 'default-groceries',
  pinned: false,
  archived: false,
  position: 1,
  pinnedPosition: null,
  createdAt: 100,
  updatedAt: 100,
  positionUpdatedAt: 100,
  pinUpdatedAt: 100,
  deletedAt: null,
  searchText: '',
  ...over,
});

let db: Db;
let notes: NoteRepository;
let categories: NoteCategoryRepository;
beforeEach(async () => {
  db = createNodeDb();
  await migrate(db);
  notes = new NoteRepository(db);
  categories = new NoteCategoryRepository(db);
});

describe('migration v5', () => {
  it('upgrades a v4 database keeping reminders and occurrences unchanged', async () => {
    const old = createNodeDb();
    await migrateTo(old, 4);
    const before = await old.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    expect(before?.user_version).toBe(4);
    const occurrences = new OccurrenceRepository(old);
    await insertLegacyReminder(old, makeReminder());
    await insertLegacyReminder(old, makeReminder({ id: 'r2', title: 'Other' }));
    await occurrences.upsertMany(['o1', 'o2', 'o3'].map((id) => makeOccurrence({ id })));
    const rBefore = await old.getAllAsync('SELECT * FROM reminders ORDER BY id');
    const oBefore = await old.getAllAsync('SELECT * FROM occurrences ORDER BY id');
    expect(rBefore).toHaveLength(2);
    expect(oBefore).toHaveLength(3);

    await migrateTo(old, 5);
    const after = await old.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    expect(after?.user_version).toBe(5);
    const rAfter = await old.getAllAsync<Record<string, unknown>>('SELECT * FROM reminders ORDER BY id');
    expect(rAfter.map(({ note_id, ...rest }) => ({ note_id, rest }))).toEqual(
      (rBefore as Record<string, unknown>[]).map((rest) => ({ note_id: null, rest })),
    );
    expect(await old.getAllAsync('SELECT * FROM occurrences ORDER BY id')).toEqual(oBefore);
  });
});

describe('NoteRepository', () => {
  it('round-trips a note with items as an array', async () => {
    await notes.upsert(makeNote());
    expect(await notes.get('n1')).toEqual(makeNote({ searchText: 'shopping  milk eggs' }));
    const row = await db.getFirstAsync<{ search_text: string }>('SELECT search_text FROM notes WHERE id = ?', 'n1');
    expect(row?.search_text).toBe('shopping  milk eggs');
  });

  it('reads a row with corrupt or non-array items_json as no items', async () => {
    await notes.upsert(makeNote({ id: 'a' }));
    await notes.upsert(makeNote({ id: 'b' }));
    await db.runAsync("UPDATE notes SET items_json = '[{oops' WHERE id = 'a'");
    await db.runAsync("UPDATE notes SET items_json = '{}' WHERE id = 'b'");
    expect((await notes.get('a'))?.items).toEqual([]);
    expect((await notes.listAll()).map((n) => n.items)).toEqual([[], []]);
  });

  it('drops malformed checklist entries and keeps the valid ones', async () => {
    await notes.upsert(makeNote({ id: 'a' }));
    await db.runAsync(
      `UPDATE notes SET items_json = '[1, {"id":"a","text":"ok","done":false}, {"text":5}, null, {"id":"b","text":"x","done":"no"}]' WHERE id = 'a'`,
    );
    expect((await notes.get('a'))?.items).toEqual([{ id: 'a', text: 'ok', done: false }]);
  });

  it('returns the stored search text on the loaded note', async () => {
    await notes.upsert(makeNote({ title: 'Café' }));
    expect((await notes.get('n1'))?.searchText).toBe('cafe  milk eggs');
    expect((await notes.listAll())[0]?.searchText).toBe('cafe  milk eggs');
  });

  it('upsert updates an existing note', async () => {
    await notes.upsert(makeNote());
    await notes.upsert(makeNote({ title: 'Café', pinned: true, pinnedPosition: 2 }));
    const n = await notes.get('n1');
    expect(n?.pinned).toBe(true);
    expect(n?.pinnedPosition).toBe(2);
    const row = await db.getFirstAsync<{ search_text: string }>('SELECT search_text FROM notes WHERE id = ?', 'n1');
    expect(row?.search_text).toBe('cafe  milk eggs');
  });

  it('listAll excludes tombstones but includes archived', async () => {
    await notes.upsert(makeNote({ id: 'a' }));
    await notes.upsert(makeNote({ id: 'b', archived: true, position: 2 }));
    await notes.upsert(makeNote({ id: 'c', position: 3 }));
    await notes.tombstone('c', 500);
    expect((await notes.listAll()).map((n) => n.id)).toEqual(['a', 'b']);
    expect(await notes.get('c')).toBeNull();
  });

  it('clearCategory nulls the category on exactly that category notes and bumps updated_at', async () => {
    await notes.upsert(makeNote({ id: 'a', categoryId: 'x' }));
    await notes.upsert(makeNote({ id: 'b', categoryId: 'y', position: 2 }));
    await notes.clearCategory('x', 999);
    const a = await notes.get('a');
    const b = await notes.get('b');
    expect(a?.categoryId).toBeNull();
    expect(a?.updatedAt).toBe(999);
    expect(b?.categoryId).toBe('y');
    expect(b?.updatedAt).toBe(100);
  });

  it('renumber writes 1..n in the given order', async () => {
    for (const id of ['a', 'b', 'c']) await notes.upsert(makeNote({ id, position: 0.5 }));
    await notes.renumber(['c', 'a', 'b'], 'position', 700);
    const byId = Object.fromEntries((await notes.listAll()).map((n) => [n.id, n]));
    expect([byId.c.position, byId.a.position, byId.b.position]).toEqual([1, 2, 3]);
    // A renumber is an order change: only the order clock moves, so it can never overwrite an edit elsewhere.
    expect(byId.a).toMatchObject({ updatedAt: 100, positionUpdatedAt: 700, pinUpdatedAt: 100 });
    await notes.renumber(['b', 'a'], 'pinnedPosition', 800);
    const again = Object.fromEntries((await notes.listAll()).map((n) => [n.id, n]));
    expect([again.b.pinnedPosition, again.a.pinnedPosition]).toEqual([1, 2]);
    expect(again.a).toMatchObject({ updatedAt: 100, positionUpdatedAt: 700, pinUpdatedAt: 800 });
  });

  it('getIncludingDeleted returns a tombstone too', async () => {
    await notes.upsert(makeNote({ id: 'a' }));
    await notes.tombstone('a', 50);
    expect(await notes.get('a')).toBeNull();
    expect(await notes.getIncludingDeleted('a')).toMatchObject({ id: 'a', deletedAt: 50, updatedAt: 50 });
  });

  it('maxPosition is null when empty, else the highest live position', async () => {
    expect(await notes.maxPosition()).toBeNull();
    await notes.upsert(makeNote({ id: 'a', position: 4 }));
    await notes.upsert(makeNote({ id: 'b', position: 2 }));
    expect(await notes.maxPosition()).toBe(4);
  });
});

describe('NoteCategoryRepository', () => {
  it('seedDefaults inserts 5 once, then 0, and does not resurrect a tombstone', async () => {
    expect(await categories.seedDefaults(10)).toBe(5);
    expect(await categories.seedDefaults(11)).toBe(0);
    const all = await categories.listAll();
    expect(all.map((c) => c.id)).toEqual([
      'default-general',
      'default-groceries',
      'default-personal',
      'default-work',
      'default-ideas',
    ]);
    // Seeded at clock 0: any version of a default in the backup (renamed, moved, deleted) wins over a fresh seed.
    expect(all[0]).toMatchObject({ name: null, defaultKey: 'general', position: 1, createdAt: 10, updatedAt: 0, positionUpdatedAt: 0 });
    await categories.tombstone('default-work', 20);
    expect(await categories.seedDefaults(30)).toBe(0);
    expect(await categories.get('default-work')).toBeNull();
    expect((await categories.listAll()).map((c) => c.id)).not.toContain('default-work');
    expect(await categories.everExisted('default-work')).toBe(true);
    expect(await categories.everExisted('nope')).toBe(false);
  });

  it('upsert/get round-trips a custom category', async () => {
    const c = {
      id: 'c1',
      name: 'Trips',
      defaultKey: null,
      color: 'teal' as const,
      icon: 'cart',
      position: 7,
      createdAt: 1,
      updatedAt: 2,
      positionUpdatedAt: 3,
      deletedAt: null,
    };
    await categories.upsert(c);
    expect(await categories.get('c1')).toEqual(c);
  });
});
