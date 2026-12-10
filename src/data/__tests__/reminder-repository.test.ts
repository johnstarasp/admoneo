import { createNodeDb } from '@test/support/node-db';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';

import { migrate } from '@/data/db/migrations';
import type { Db } from '@/data/db/types';
import { OccurrenceRepository } from '@/data/occurrence-repository';
import { ReminderRepository } from '@/data/reminder-repository';
import { SyncRepository } from '@/data/sync-repository';

let db: Db;
let reminders: ReminderRepository;
let occurrences: OccurrenceRepository;
beforeEach(async () => {
  db = createNodeDb();
  await migrate(db);
  reminders = new ReminderRepository(db);
  occurrences = new OccurrenceRepository(db);
});

describe('ReminderRepository note links', () => {
  it('round-trips noteId', async () => {
    await reminders.upsert(makeReminder({ noteId: 'n1' }));
    expect(await reminders.get('r1')).toEqual(makeReminder({ noteId: 'n1' }));
  });

  it('an upsert writes the link as given: local edits carry it, and a null (an explicit remote unlink) clears it', async () => {
    await reminders.upsert(makeReminder({ noteId: 'n1' }));
    await reminders.upsert(makeReminder({ title: 'Edited', noteId: 'n1', updatedAt: 5 }));
    expect(await reminders.get('r1')).toMatchObject({ title: 'Edited', noteId: 'n1', updatedAt: 5 });
    await reminders.upsert(makeReminder({ title: 'Edited', noteId: null, updatedAt: 6 }));
    expect(await reminders.get('r1')).toMatchObject({ noteId: null, updatedAt: 6 });
  });

  const flag = async () =>
    (await db.getFirstAsync<{ applying_remote: number }>('SELECT applying_remote FROM sync_flags WHERE id = 1'))
      ?.applying_remote;

  it('clearNoteLink nulls exactly that note links, locally only: updated_at kept, nothing queued', async () => {
    await reminders.upsert(makeReminder({ id: 'a', noteId: 'n1', updatedAt: 7 }));
    await reminders.upsert(makeReminder({ id: 'b', noteId: 'n2' }));
    await reminders.upsert(makeReminder({ id: 'c', noteId: 'n1', deletedAt: 3, updatedAt: 3 }));
    const sync = new SyncRepository(db);
    await sync.ack(await sync.pendingOutbox(100));
    let unlinked = 0;
    await db.withTransactionAsync(async () => {
      unlinked = await reminders.clearNoteLink('n1');
    });
    expect(unlinked).toBe(2);
    expect(await reminders.get('a')).toMatchObject({ noteId: null, updatedAt: 7 });
    expect(await reminders.get('b')).toMatchObject({ noteId: 'n2', updatedAt: 1 });
    expect(await reminders.getIncludingDeleted('c')).toMatchObject({ noteId: null, updatedAt: 3 });
    expect(await sync.pendingOutbox(100)).toEqual([]);
    expect(await flag()).toBe(0);

    // A later normal edit is queued as before.
    await reminders.upsert(makeReminder({ id: 'a', title: 'Edited', updatedAt: 9 }));
    expect((await sync.pendingOutbox(100)).map((e) => e.id)).toEqual(['a']);
  });

  it('clearNoteLink resets the applying_remote flag when the update throws', async () => {
    await reminders.upsert(makeReminder({ id: 'a', noteId: 'n1' }));
    const run = db.runAsync.bind(db);
    jest.spyOn(db, 'runAsync').mockImplementation(async (sql: string, ...params: unknown[]) => {
      if (sql.startsWith('UPDATE reminders SET note_id')) throw new Error('boom');
      return run(sql, ...(params as never[]));
    });
    await expect(
      db.withTransactionAsync(async () => {
        await reminders.clearNoteLink('n1');
      }),
    ).rejects.toThrow('boom');
    expect(await flag()).toBe(0);
    expect((await reminders.get('a'))?.noteId).toBe('n1');
  });

  it('listByNote returns the non-deleted reminders of a note', async () => {
    await reminders.upsert(makeReminder({ id: 'a', noteId: 'n1', status: 'stopped' }));
    await reminders.upsert(makeReminder({ id: 'b', noteId: 'n2' }));
    await reminders.upsert(makeReminder({ id: 'c', noteId: 'n1', deletedAt: 3 }));
    expect((await reminders.listByNote('n1')).map((r) => r.id)).toEqual(['a']);
  });

  it('noteIdsWithUpcoming lists notes whose active reminder has a pending occurrence', async () => {
    await reminders.upsert(makeReminder({ id: 'up', noteId: 'n1' }));
    await occurrences.upsertMany([makeOccurrence({ id: 'o-up', reminderId: 'up' })]);
    await reminders.upsert(makeReminder({ id: 'done', noteId: 'n2' }));
    await occurrences.upsertMany([makeOccurrence({ id: 'o-done', reminderId: 'done', status: 'done', completedAt: 2 })]);
    await reminders.upsert(makeReminder({ id: 'stopped', noteId: 'n3', status: 'stopped' }));
    await occurrences.upsertMany([makeOccurrence({ id: 'o-stopped', reminderId: 'stopped' })]);
    await reminders.upsert(makeReminder({ id: 'gone', noteId: 'n4', deletedAt: 3 }));
    await occurrences.upsertMany([makeOccurrence({ id: 'o-gone', reminderId: 'gone' })]);
    await reminders.upsert(makeReminder({ id: 'tomb', noteId: 'n5' }));
    await occurrences.upsertMany([makeOccurrence({ id: 'o-tomb', reminderId: 'tomb', deletedAt: 3 })]);
    await reminders.upsert(makeReminder({ id: 'nolink' }));
    await occurrences.upsertMany([makeOccurrence({ id: 'o-nolink', reminderId: 'nolink' })]);
    expect(await reminders.noteIdsWithUpcoming()).toEqual(['n1']);
  });
});
