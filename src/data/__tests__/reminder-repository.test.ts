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

  it('an upsert without a noteId keeps the stored link', async () => {
    await reminders.upsert(makeReminder({ noteId: 'n1' }));
    await reminders.upsert(makeReminder({ title: 'Edited', noteId: null, updatedAt: 5 }));
    expect(await reminders.get('r1')).toMatchObject({ title: 'Edited', noteId: 'n1', updatedAt: 5 });
  });

  it('clearNoteLink nulls exactly that note links, bumps updated_at and queues them for sync', async () => {
    await reminders.upsert(makeReminder({ id: 'a', noteId: 'n1' }));
    await reminders.upsert(makeReminder({ id: 'b', noteId: 'n2' }));
    await reminders.upsert(makeReminder({ id: 'c', noteId: 'n1', deletedAt: 3, updatedAt: 3 }));
    const sync = new SyncRepository(db);
    await sync.ack(await sync.pendingOutbox(100));
    await reminders.clearNoteLink('n1', 50);
    expect(await reminders.get('a')).toMatchObject({ noteId: null, updatedAt: 50 });
    expect(await reminders.get('b')).toMatchObject({ noteId: 'n2', updatedAt: 1 });
    expect(await reminders.getIncludingDeleted('c')).toMatchObject({ noteId: null });
    expect((await sync.pendingOutbox(100)).map((e) => e.id).sort()).toEqual(['a', 'c']);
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
