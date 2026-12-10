import { createNodeDb } from '@test/support/node-db';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';
import { insertLegacyReminder } from '@test/support/legacy-reminder';

import { migrate, migrateTo } from '@/data/db/migrations';
import type { Db } from '@/data/db/types';
import { NoteCategoryRepository } from '@/data/note-category-repository';
import { NoteRepository } from '@/data/note-repository';
import { OccurrenceRepository } from '@/data/occurrence-repository';
import { SyncRepository } from '@/data/sync-repository';

const insertV5Note = (db: Db, id: string, updatedAt: number) =>
  db.runAsync(
    `INSERT INTO notes (id, kind, title, body, items_json, category_id, pinned, archived, position, pinned_position, search_text, created_at, updated_at, deleted_at)
     VALUES (?, 'text', 'T', 'B', '[]', NULL, 0, 0, 1, NULL, 't b', 1, ?, NULL)`,
    id,
    updatedAt,
  );

const insertV5Category = (db: Db, id: string, name: string | null, defaultKey: string | null, color: string, icon: string, position: number) =>
  db.runAsync(
    `INSERT INTO note_categories (id, name, default_key, color, icon, position, created_at, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, 50, 50, NULL)`,
    id,
    name,
    defaultKey,
    color,
    icon,
    position,
  );

const outbox = async (db: Db) =>
  (await new SyncRepository(db).pendingOutbox(100)).map(({ kind, id }) => `${kind}:${id}`).sort();

describe('migration v6 (notes sync)', () => {
  let db: Db;
  beforeEach(async () => {
    db = createNodeDb();
    await migrateTo(db, 5);
    await insertLegacyReminder(db, makeReminder({ id: 'r1' }));
    await insertLegacyReminder(db, makeReminder({ id: 'r2' }));
    await db.runAsync("UPDATE reminders SET note_id = 'n1' WHERE id = 'r2'");
    await new OccurrenceRepository(db).upsertMany([makeOccurrence({ id: 'o1' })]);
    await insertV5Note(db, 'n1', 70);
    await insertV5Note(db, 'n2', 80);
    // A pristine default, a renamed default, a moved default and a user category.
    await insertV5Category(db, 'default-general', null, 'general', 'grey', 'note', 1);
    await insertV5Category(db, 'default-groceries', 'Shopping', 'groceries', 'green', 'cart', 2);
    await insertV5Category(db, 'default-personal', null, 'personal', 'blue', 'person', 9);
    await insertV5Category(db, 'c1', 'Trips', null, 'teal', 'plane', 6);
    // Only r1 and o1 are still waiting to be pushed.
    await db.runAsync("DELETE FROM sync_outbox WHERE id NOT IN ('r1', 'o1')");
  });

  it('keeps the pending entries and queues every note, category and linked reminder once', async () => {
    await migrate(db);
    expect((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version).toBe(6);
    expect(await outbox(db)).toEqual([
      'category:c1',
      'category:default-general',
      'category:default-groceries',
      'category:default-personal',
      'note:n1',
      'note:n2',
      'occurrence:o1',
      'reminder:r1',
      'reminder:r2',
    ]);
  });

  it('starts the order and pin clocks at the content clock', async () => {
    await migrate(db);
    const n1 = await new NoteRepository(db).get('n1');
    expect(n1).toMatchObject({ updatedAt: 70, positionUpdatedAt: 70, pinUpdatedAt: 70 });
    expect(await new NoteCategoryRepository(db).get('c1')).toMatchObject({ updatedAt: 50, positionUpdatedAt: 50 });
  });

  it('turns untouched defaults back to clock 0, so a backed-up edit of them always wins', async () => {
    await migrate(db);
    const categories = new NoteCategoryRepository(db);
    expect(await categories.get('default-general')).toMatchObject({ updatedAt: 0, positionUpdatedAt: 0 });
    expect(await categories.get('default-groceries')).toMatchObject({ updatedAt: 50, positionUpdatedAt: 0 });
    expect(await categories.get('default-personal')).toMatchObject({ updatedAt: 0, positionUpdatedAt: 50 });
  });

  it('accepts the new kinds and queues later note and category changes through triggers', async () => {
    await migrate(db);
    const sync = new SyncRepository(db);
    await sync.ack(await sync.pendingOutbox(100));
    await db.runAsync("UPDATE notes SET title = 'X' WHERE id = 'n1'");
    await db.runAsync("UPDATE note_categories SET name = 'Y' WHERE id = 'c1'");
    await db.runAsync("UPDATE reminders SET title = 'Z' WHERE id = 'r1'");
    await db.runAsync("UPDATE occurrences SET status = 'done' WHERE id = 'o1'");
    expect(await outbox(db)).toEqual(['category:c1', 'note:n1', 'occurrence:o1', 'reminder:r1']);
    await expect(db.runAsync("INSERT INTO sync_outbox (kind, id) VALUES ('bogus', 'x')")).rejects.toThrow();
  });

  it('a fresh database reaches the same schema', async () => {
    const fresh = createNodeDb();
    await migrate(fresh);
    const cols = await fresh.getAllAsync<{ name: string }>("SELECT name FROM pragma_table_info('notes')");
    expect(cols.map((c) => c.name)).toEqual(expect.arrayContaining(['position_updated_at', 'pin_updated_at']));
  });
});
