import { createNodeDb } from '@test/support/node-db';
import { makeCategory, makeNote, makeReminder } from '@test/support/fixtures';

import { migrate } from '@/data/db/migrations';
import type { Db } from '@/data/db/types';
import { NoteCategoryRepository } from '@/data/note-category-repository';
import { NoteRepository } from '@/data/note-repository';
import { ReminderRepository } from '@/data/reminder-repository';
import { SyncRepository } from '@/data/sync-repository';
import type { RemoteReminder } from '@/domain/sync-docs';

let db: Db;
let notes: NoteRepository;
let categories: NoteCategoryRepository;
let reminders: ReminderRepository;
let sync: SyncRepository;
beforeEach(async () => {
  db = createNodeDb();
  await migrate(db);
  notes = new NoteRepository(db);
  categories = new NoteCategoryRepository(db);
  reminders = new ReminderRepository(db);
  sync = new SyncRepository(db);
});

const entries = async () => (await sync.pendingOutbox(100)).map(({ kind, id }) => `${kind}:${id}`).sort();
const clearOutbox = async () => sync.ack(await sync.pendingOutbox(1000));
const applyNotes = async (c: Parameters<SyncRepository['applyRemoteNotes']>[0]) => {
  let out!: Awaited<ReturnType<SyncRepository['applyRemoteNotes']>>;
  await db.withTransactionAsync(async () => {
    out = await sync.applyRemoteNotes(c);
  });
  return out;
};
const applyReminders = (rs: RemoteReminder[]) =>
  db.withTransactionAsync(async () => {
    await sync.applyRemote({ reminders: rs, occurrences: [] });
  });

describe('outbox for notes and categories', () => {
  it('queues note and category writes, and loads them (tombstones included) for push', async () => {
    await notes.upsert(makeNote({ id: 'n1' }));
    await notes.upsert(makeNote({ id: 'n2' }));
    await notes.tombstone('n2', 9);
    await categories.upsert(makeCategory({ id: 'c1' }));
    expect(await entries()).toEqual(['category:c1', 'note:n1', 'note:n2']);
    const rows = await sync.loadForPush(await sync.pendingOutbox(100));
    expect(rows.notes.map((n) => [n.id, n.deletedAt])).toEqual([
      ['n1', null],
      ['n2', 9],
    ]);
    expect(rows.categories.map((c) => c.id)).toEqual(['c1']);
  });

  it('enqueueAll queues notes and categories too', async () => {
    await notes.upsert(makeNote({ id: 'n1' }));
    await categories.upsert(makeCategory({ id: 'c1' }));
    await clearOutbox();
    await sync.enqueueAll();
    expect(await entries()).toEqual(['category:c1', 'note:n1']);
  });

  it('pendingOutbox can page past entries already handled in this run', async () => {
    for (const id of ['a', 'b', 'c']) await notes.upsert(makeNote({ id }));
    const [first] = await sync.pendingOutbox(1);
    const next = await sync.pendingOutbox(10, first.seq);
    expect(next.map((e) => e.id)).toEqual(['b', 'c']);
  });
});

describe('applyRemoteNotes', () => {
  it('stores a new remote note without queueing it', async () => {
    const out = await applyNotes({ notes: [makeNote({ id: 'n1', title: 'From cloud' })], categories: [] });
    expect(out.applied).toBe(1);
    expect(out.changedNoteIds).toEqual(['n1']);
    expect(await notes.get('n1')).toMatchObject({ title: 'From cloud' });
    expect(await entries()).toEqual([]);
  });

  it('merges by group: the local edit stays and is queued; the remote move lands', async () => {
    await notes.upsert(makeNote({ id: 'n1', title: 'Local edit', updatedAt: 20, positionUpdatedAt: 10 }));
    await clearOutbox();
    await applyNotes({ notes: [makeNote({ id: 'n1', title: 'Old', updatedAt: 10, position: 9, positionUpdatedAt: 30 })], categories: [] });
    expect(await notes.get('n1')).toMatchObject({ title: 'Local edit', position: 9 });
    expect(await entries()).toEqual(['note:n1']);
  });

  it('drops the pending entry when the remote wins every group', async () => {
    await notes.upsert(makeNote({ id: 'n1', title: 'Local', updatedAt: 5 }));
    await applyNotes({ notes: [makeNote({ id: 'n1', title: 'Remote', updatedAt: 6 })], categories: [] });
    expect(await notes.get('n1')).toMatchObject({ title: 'Remote' });
    expect(await entries()).toEqual([]);
  });

  it('a remote tombstone deletes the note, unlinks its reminders locally, and reports it', async () => {
    await notes.upsert(makeNote({ id: 'n1', title: 'Secret', updatedAt: 50 }));
    await reminders.upsert(makeReminder({ id: 'r1', noteId: 'n1', updatedAt: 7 }));
    await clearOutbox();
    const out = await applyNotes({ notes: [makeNote({ id: 'n1', title: '', deletedAt: 20, updatedAt: 20 })], categories: [] });
    expect(out.deletedNoteIds).toEqual(['n1']);
    expect(await notes.get('n1')).toBeNull();
    expect(await reminders.get('r1')).toMatchObject({ noteId: null, updatedAt: 7 });
    expect(await entries()).toEqual([]);
    const flag = await db.getFirstAsync<{ applying_remote: number }>('SELECT applying_remote FROM sync_flags');
    expect(flag?.applying_remote).toBe(0);
  });

  it('a local tombstone beats a later remote edit and is queued, with no ping-pong once both agree', async () => {
    await notes.upsert(makeNote({ id: 'n1', title: 'Gone' }));
    await notes.tombstone('n1', 20);
    await clearOutbox();
    await applyNotes({ notes: [makeNote({ id: 'n1', title: 'Edited later', updatedAt: 99 })], categories: [] });
    expect(await notes.get('n1')).toBeNull();
    expect(await entries()).toEqual(['note:n1']);
    await clearOutbox();
    // The pushed tombstone comes back without its text: that is the same doc, nothing more to push.
    await applyNotes({ notes: [makeNote({ id: 'n1', title: '', deletedAt: 20, updatedAt: 20 })], categories: [] });
    expect(await entries()).toEqual([]);
  });

  it('re-reading a known doc (the pull overlap) changes nothing', async () => {
    await applyNotes({ notes: [makeNote({ id: 'n1' })], categories: [] });
    const out = await applyNotes({ notes: [makeNote({ id: 'n1' })], categories: [] });
    expect(out.applied).toBe(0);
    expect(out.changedNoteIds).toEqual([]);
  });

  it('a backed-up rename wins over a freshly seeded default', async () => {
    await categories.seedDefaults(1000);
    await clearOutbox();
    const renamed = makeCategory({ id: 'default-work', name: 'Job', defaultKey: 'work', color: 'orange', icon: 'briefcase', position: 1, updatedAt: 500, positionUpdatedAt: 500 });
    await applyNotes({ notes: [], categories: [renamed] });
    expect(await categories.get('default-work')).toMatchObject({ name: 'Job', position: 1 });
    expect(await entries()).toEqual([]);
  });

  it('a backed-up deletion of a default sticks', async () => {
    await categories.seedDefaults(1000);
    const deleted = makeCategory({ id: 'default-work', name: null, defaultKey: 'work', deletedAt: 3, updatedAt: 3 });
    await applyNotes({ notes: [], categories: [deleted] });
    expect(await categories.get('default-work')).toBeNull();
  });
});

describe('applyRemote: the reminder note link', () => {
  beforeEach(async () => {
    await notes.upsert(makeNote({ id: 'live' }));
    await notes.upsert(makeNote({ id: 'gone' }));
    await notes.tombstone('gone', 5);
  });
  const remote = (over: Partial<RemoteReminder>): RemoteReminder => ({ ...makeReminder({ updatedAt: 10 }), ...over });

  it('takes the remote link, and an explicit null unlinks', async () => {
    await applyReminders([remote({ noteId: 'live' })]);
    expect(await reminders.get('r1')).toMatchObject({ noteId: 'live' });
    await applyReminders([remote({ noteId: null, updatedAt: 11 })]);
    expect(await reminders.get('r1')).toMatchObject({ noteId: null });
  });

  it('keeps the local link when the doc has no field (an older app wrote it)', async () => {
    await reminders.upsert(makeReminder({ noteId: 'live', updatedAt: 1 }));
    await applyReminders([remote({ title: 'Edited on old app', noteId: undefined })]);
    expect(await reminders.get('r1')).toMatchObject({ title: 'Edited on old app', noteId: 'live' });
  });

  it('stores a link to a note deleted here as no link; keeps a link to a note not here yet', async () => {
    await applyReminders([remote({ noteId: 'gone' })]);
    expect(await reminders.get('r1')).toMatchObject({ noteId: null });
    await applyReminders([remote({ id: 'r2', noteId: 'later' })]);
    expect(await reminders.get('r2')).toMatchObject({ noteId: 'later' });
  });

  it('on a tie, adopts a link this device lacks (queued at upgrade by the other device) without queueing', async () => {
    await reminders.upsert(makeReminder({ noteId: null, updatedAt: 10 }));
    await clearOutbox();
    await applyReminders([remote({ noteId: 'live' })]);
    expect(await reminders.get('r1')).toMatchObject({ noteId: 'live', updatedAt: 10 });
    expect(await entries()).toEqual([]);
  });
});
