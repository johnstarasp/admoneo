import { createNodeDb } from '@test/support/node-db';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';

import { migrate } from '@/data/db/migrations';
import type { Db } from '@/data/db/types';
import { AppliedActionRepository } from '@/data/applied-action-repository';
import { OccurrenceRepository } from '@/data/occurrence-repository';
import { ReminderRepository } from '@/data/reminder-repository';
import { notifyChanged, subscribe } from '@/data/changes';

let db: Db;
beforeEach(async () => {
  db = createNodeDb();
  await migrate(db);
});

describe('migrate', () => {
  it('is idempotent and sets user_version 2', async () => {
    await migrate(db);
    const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    expect(row?.user_version).toBe(2);
  });

  it('upgrades a v1 database, keeping its data', async () => {
    const old = createNodeDb();
    // A v1 schema as shipped: tables without applied_actions.
    await migrate(old);
    await old.execAsync('DROP TABLE applied_actions; PRAGMA user_version = 1');
    await new ReminderRepository(old).upsert(makeReminder());
    await migrate(old);
    expect(await new ReminderRepository(old).get('r1')).toEqual(makeReminder());
    const repo = new AppliedActionRepository(old);
    expect(await repo.has('k')).toBe(false);
  });
});

describe('AppliedActionRepository', () => {
  it('records keys once and prunes old ones', async () => {
    const repo = new AppliedActionRepository(db);
    expect(await repo.has('a')).toBe(false);
    await repo.record('a', 100);
    await repo.record('b', 500);
    expect(await repo.has('a')).toBe(true);
    expect(await repo.pruneBefore(200)).toBe(1);
    expect(await repo.has('a')).toBe(false);
    expect(await repo.has('b')).toBe(true);
  });
});

describe('ReminderRepository', () => {
  it('round-trips schedule deep-equal', async () => {
    const repo = new ReminderRepository(db);
    const r = makeReminder({
      note: 'n',
      schedule: {
        type: 'repeat',
        startsAt: 5,
        rule: { kind: 'weekly', days: [1, 3], time: { hour: 8, minute: 30 } },
      },
    });
    await repo.upsert(r);
    expect(await repo.get('r1')).toEqual(r);
  });

  it('softDelete hides from listActive and listAll but get still returns null', async () => {
    const repo = new ReminderRepository(db);
    await repo.upsert(makeReminder());
    await repo.upsert(makeReminder({ id: 'r2', status: 'completed' }));
    expect((await repo.listActive()).map((r) => r.id)).toEqual(['r1']);
    expect((await repo.listAll()).map((r) => r.id).sort()).toEqual(['r1', 'r2']);
    await repo.softDelete('r1', 99);
    expect(await repo.listActive()).toEqual([]);
    expect((await repo.listAll()).map((r) => r.id)).toEqual(['r2']);
    expect(await repo.get('r1')).toBeNull();
    expect(await repo.getIncludingDeleted('r1')).toMatchObject({ id: 'r1', deletedAt: 99 });
    expect(await repo.getIncludingDeleted('missing')).toBeNull();
  });
});

describe('OccurrenceRepository', () => {
  it('upsertMany updates an existing occurrence by id', async () => {
    const repo = new OccurrenceRepository(db);
    await repo.upsertMany([makeOccurrence(), makeOccurrence({ id: 'o2', scheduledAt: 5 })]);
    await repo.upsertMany([makeOccurrence({ status: 'done', completedAt: 7 })]);
    const o = await repo.get('o1');
    expect(o?.status).toBe('done');
    expect(o?.completedAt).toBe(7);
    expect((await repo.listForReminder('r1')).length).toBe(2);
  });

  it('upsertMany is atomic', async () => {
    const repo = new OccurrenceRepository(db);
    await expect(
      repo.upsertMany([makeOccurrence(), { ...makeOccurrence({ id: 'o2' }), status: null as never }]),
    ).rejects.toThrow();
    expect(await repo.listForReminder('r1')).toEqual([]);
  });

  it('upsertMany inTransaction joins the caller transaction (rolled back with it)', async () => {
    const repo = new OccurrenceRepository(db);
    await expect(
      db.withTransactionAsync(async () => {
        await repo.upsertMany([makeOccurrence()], { inTransaction: true });
        throw new Error('later write failed');
      }),
    ).rejects.toThrow('later write failed');
    expect(await repo.listForReminder('r1')).toEqual([]);

    await db.withTransactionAsync(() => repo.upsertMany([makeOccurrence()], { inTransaction: true }));
    expect(await repo.listForReminder('r1')).toHaveLength(1);
  });

  it('listForReminder includes tombstones; listPending/listPast exclude them', async () => {
    const repo = new OccurrenceRepository(db);
    await repo.upsertMany([
      makeOccurrence({ id: 'a' }),
      makeOccurrence({ id: 'b', deletedAt: 5 }),
      makeOccurrence({ id: 'c', status: 'done', fireAt: 50 }),
      makeOccurrence({ id: 'd', status: 'missed', fireAt: 60, deletedAt: 5 }),
    ]);
    expect((await repo.listForReminder('r1')).map((o) => o.id).sort()).toEqual(['a', 'b', 'c', 'd']);
    expect((await repo.listPending()).map((o) => o.id)).toEqual(['a']);
    expect((await repo.listPast(0)).map((o) => o.id)).toEqual(['c']);
    expect(await repo.listPast(55)).toEqual([]);
  });

  it('pruneBefore deletes old non-pending but never pending', async () => {
    const repo = new OccurrenceRepository(db);
    await repo.upsertMany([
      makeOccurrence({ id: 'p', fireAt: 1 }),
      makeOccurrence({ id: 'd', status: 'done', fireAt: 1 }),
      makeOccurrence({ id: 'm', status: 'missed', fireAt: 2 }),
      makeOccurrence({ id: 'new', status: 'done', fireAt: 100 }),
    ]);
    expect(await repo.pruneBefore(10)).toBe(2);
    expect((await repo.listForReminder('r1')).map((o) => o.id).sort()).toEqual(['new', 'p']);
  });

  it('softDeleteFuturePending tombstones only later pending rows', async () => {
    const repo = new OccurrenceRepository(db);
    await repo.upsertMany([
      makeOccurrence({ id: 'past', scheduledAt: 10 }),
      makeOccurrence({ id: 'fut', scheduledAt: 100 }),
      makeOccurrence({ id: 'futdone', scheduledAt: 100, status: 'done' }),
      makeOccurrence({ id: 'other', reminderId: 'r2', scheduledAt: 100 }),
    ]);
    expect(await repo.softDeleteFuturePending('r1', 10, 500)).toBe(1);
    const fut = (await repo.listForReminder('r1')).find((o) => o.id === 'fut');
    expect(fut?.deletedAt).toBe(500);
    expect(fut?.updatedAt).toBe(500);
    expect((await repo.listPending()).map((o) => o.id).sort()).toEqual(['other', 'past']);
  });
});

describe('changes', () => {
  it('notifies subscribers until unsubscribed', () => {
    const fn = jest.fn();
    const off = subscribe(fn);
    notifyChanged();
    off();
    notifyChanged();
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
