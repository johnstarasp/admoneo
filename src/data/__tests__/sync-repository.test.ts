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
let sync: SyncRepository;
beforeEach(async () => {
  db = createNodeDb();
  await migrate(db);
  reminders = new ReminderRepository(db);
  occurrences = new OccurrenceRepository(db);
  sync = new SyncRepository(db);
});

const apply = (c: Parameters<SyncRepository['applyRemote']>[0]) =>
  db.withTransactionAsync(async () => {
    await sync.applyRemote(c);
  });

const flag = async () =>
  (await db.getFirstAsync<{ applying_remote: number }>('SELECT applying_remote FROM sync_flags'))?.applying_remote;

describe('outbox triggers', () => {
  it('queues an upserted reminder and occurrence', async () => {
    await reminders.upsert(makeReminder());
    await occurrences.upsertMany([makeOccurrence()]);
    const entries = await sync.pendingOutbox(10);
    expect(entries.map(({ kind, id }) => ({ kind, id }))).toEqual([
      { kind: 'reminder', id: 'r1' },
      { kind: 'occurrence', id: 'o1' },
    ]);
  });

  it('re-queues a re-edited row with a larger seq and a single entry', async () => {
    await reminders.upsert(makeReminder());
    const [first] = await sync.pendingOutbox(10);
    await reminders.upsert(makeReminder({ title: 'Changed', updatedAt: 2 }));
    const entries = await sync.pendingOutbox(10);
    expect(entries).toHaveLength(1);
    expect(entries[0].seq).toBeGreaterThan(first.seq);
  });

  it('ack of the old seq keeps a row re-edited during the push', async () => {
    await reminders.upsert(makeReminder());
    const pushed = await sync.pendingOutbox(10);
    await reminders.upsert(makeReminder({ updatedAt: 2 }));
    await sync.ack(pushed);
    expect(await sync.outboxSize()).toBe(1);
    await sync.ack(await sync.pendingOutbox(10));
    expect(await sync.outboxSize()).toBe(0);
  });

  it('does not queue deletes (pruning is local-only)', async () => {
    await reminders.upsert(makeReminder());
    await occurrences.upsertMany([makeOccurrence({ status: 'done', fireAt: 1 })]);
    await sync.ack(await sync.pendingOutbox(10));
    await occurrences.pruneBefore(100);
    expect(await sync.outboxSize()).toBe(0);
  });
});

describe('loadForPush / enqueueAll', () => {
  it('loads rows including tombstones and drops entries whose row is gone', async () => {
    await reminders.upsert(makeReminder({ deletedAt: 5 }));
    await occurrences.upsertMany([makeOccurrence({ status: 'done', fireAt: 1 })]);
    const entries = await sync.pendingOutbox(10);
    await occurrences.pruneBefore(100);
    const { reminders: rs, occurrences: os } = await sync.loadForPush(entries);
    expect(rs.map((r) => r.id)).toEqual(['r1']);
    expect(rs[0].deletedAt).toBe(5);
    expect(os).toEqual([]);
  });

  it('enqueueAll queues every row', async () => {
    await reminders.upsert(makeReminder());
    await occurrences.upsertMany([makeOccurrence()]);
    await sync.ack(await sync.pendingOutbox(10));
    expect(await sync.enqueueAll()).toBe(2);
    expect(await sync.outboxSize()).toBe(2);
  });
});

describe('applyRemote', () => {
  it('writes a newer remote row, leaves the outbox empty and does not queue it', async () => {
    await reminders.upsert(makeReminder());
    await sync.ack(await sync.pendingOutbox(10));
    await apply({ reminders: [makeReminder({ title: 'Remote', updatedAt: 5 })], occurrences: [makeOccurrence({ updatedAt: 5 })] });
    expect((await reminders.get('r1'))?.title).toBe('Remote');
    expect(await occurrences.get('o1')).not.toBeNull();
    expect(await sync.outboxSize()).toBe(0);
    expect(await flag()).toBe(0);
  });

  it('newer remote row clears the local entry', async () => {
    await reminders.upsert(makeReminder());
    await apply({ reminders: [makeReminder({ title: 'Remote', updatedAt: 5 })], occurrences: [] });
    expect(await sync.outboxSize()).toBe(0);
  });

  it('keeps a newer local row and its outbox entry', async () => {
    await reminders.upsert(makeReminder({ title: 'Local', updatedAt: 9 }));
    await apply({ reminders: [makeReminder({ title: 'Remote', updatedAt: 5 })], occurrences: [] });
    expect((await reminders.get('r1'))?.title).toBe('Local');
    expect(await sync.outboxSize()).toBe(1);
  });

  it('keeps local on a tie and drops the entry', async () => {
    await reminders.upsert(makeReminder({ title: 'Local', updatedAt: 5 }));
    await apply({ reminders: [makeReminder({ title: 'Remote', updatedAt: 5 })], occurrences: [] });
    expect((await reminders.get('r1'))?.title).toBe('Local');
    expect(await sync.outboxSize()).toBe(0);
  });

  it('resets applying_remote in a finally when it throws (no transaction to roll back)', async () => {
    const bad = { ...makeOccurrence(), scheduledAt: null } as unknown as ReturnType<typeof makeOccurrence>;
    await expect(sync.applyRemote({ reminders: [], occurrences: [bad] })).rejects.toThrow();
    expect(await flag()).toBe(0);
    await reminders.upsert(makeReminder());
    expect(await sync.outboxSize()).toBe(1);
  });
});

describe('migrate v3 → v4', () => {
  it('keeps data, creates the outbox and sets user_version 4', async () => {
    const old = createNodeDb();
    await migrate(old);
    await old.execAsync(
      `DROP TRIGGER reminders_outbox_ins; DROP TRIGGER reminders_outbox_upd;
       DROP TRIGGER occurrences_outbox_ins; DROP TRIGGER occurrences_outbox_upd;
       DROP TABLE sync_outbox; DROP TABLE sync_flags; PRAGMA user_version = 3`,
    );
    await new ReminderRepository(old).upsert(makeReminder());
    await migrate(old);
    const row = await old.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    expect(row?.user_version).toBe(4);
    expect(await new ReminderRepository(old).get('r1')).toEqual(makeReminder());
    expect(await new SyncRepository(old).outboxSize()).toBe(0);
  });
});
