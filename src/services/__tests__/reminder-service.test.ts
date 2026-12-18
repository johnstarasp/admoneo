import { createNodeDb } from '@test/support/node-db';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';
import { resetTimeZone, setTimeZone } from '@test/support/time-zone';

import { subscribe } from '@/data/changes';
import { migrate } from '@/data/db/migrations';
import type { Db } from '@/data/db/types';
import { OccurrenceRepository } from '@/data/occurrence-repository';
import { ReminderRepository } from '@/data/reminder-repository';
import { SyncRepository } from '@/data/sync-repository';
import type { PlannedAlert } from '@/domain/alert-plan';
import { occurrenceId } from '@/domain/ids';
import type { Schedule } from '@/domain/types';
import type { AlertScheduler } from '@/services/alert-scheduler';
import { type ReminderDraft, ReminderService } from '@/services/reminder-service';
import { telemetry } from '@/services/telemetry';

let mockSeq = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `uuid-${++mockSeq}` }));

const DAY = 86_400_000;
const HOUR = 3_600_000;
const MIN = 60_000;
// Thu 3 Dec 2026, 08:00 Europe/Athens
const T0 = new Date(2026, 11, 3, 8, 0).getTime();
const at = (dayOffset: number, hour: number, minute = 0) =>
  new Date(2026, 11, 3 + dayOffset, hour, minute).getTime();

class FakeScheduler implements AlertScheduler {
  plans: PlannedAlert[][] = [];
  dismissals: ReadonlySet<string>[] = [];
  presented: string[] = [];
  fail = false;
  isAlarmSupported(): boolean {
    return true;
  }
  async presentedOccurrenceIds(): Promise<string[]> {
    return this.presented;
  }
  async apply(plan: PlannedAlert[], dismissIds: ReadonlySet<string>): Promise<void> {
    if (this.fail) throw new Error('native boom');
    this.plans.push(plan);
    this.dismissals.push(dismissIds);
  }
  get lastDismissed(): string[] {
    return [...(this.dismissals[this.dismissals.length - 1] ?? [])].sort();
  }
  get last(): PlannedAlert[] {
    return this.plans[this.plans.length - 1] ?? [];
  }
}

let db: Db;
let reminders: ReminderRepository;
let occurrences: OccurrenceRepository;
let scheduler: FakeScheduler;
let now: number;
let service: ReminderService;
/** History rows already settled (open reminders, which History shows as missed once due, left out). */
const settledHistory = async () =>
  (await service.loadHistoryItems()).filter((h) => h.occurrence.status !== 'pending');

beforeEach(async () => {
  db = createNodeDb();
  await migrate(db);
  reminders = new ReminderRepository(db);
  occurrences = new OccurrenceRepository(db);
  scheduler = new FakeScheduler();
  now = T0;
  service = new ReminderService({ db, reminders, occurrences, scheduler, clock: () => now });
});

const daily9: Schedule = { type: 'repeat', rule: { kind: 'daily', time: { hour: 9, minute: 0 } }, startsAt: T0 };

function draft(partial: Partial<ReminderDraft> = {}): ReminderDraft {
  return {
    title: 'Take medication',
    note: null,
    alertMode: 'alarm',
    schedule: { type: 'once', dueAt: T0 + HOUR },
    snoozeMinutes: 10,
    ...partial,
  };
}

async function createOk(d: ReminderDraft) {
  const res = await service.create(d);
  if (!res.ok) throw new Error(`create failed: ${res.error}`);
  return res.value;
}

async function pendingFor(reminderId: string) {
  return (await occurrences.listPending()).filter((o) => o.reminderId === reminderId);
}

describe('create', () => {
  it('one-time → one pending occurrence and a 1-alert plan', async () => {
    const r = await createOk(draft({ title: '  Pills  ' }));
    expect(r.title).toBe('Pills');
    expect(r.status).toBe('active');
    expect(await reminders.get(r.id)).toEqual(r);

    const pending = await pendingFor(r.id);
    expect(pending).toHaveLength(1);
    expect(pending[0].id).toBe(occurrenceId(r.id, T0 + HOUR));

    expect(scheduler.last).toHaveLength(1);
    expect(scheduler.last[0]).toMatchObject({ reminderId: r.id, fireAt: T0 + HOUR, title: 'Pills', mode: 'alarm' });
  });

  it('a repeat saved during the minute of its first slot keeps today\'s slot', async () => {
    // The editor sends 10:47:00; the save lands at 10:47:10.
    now = at(0, 10, 47) + 10_000;
    const r = await createOk(
      draft({ schedule: { type: 'repeat', rule: { kind: 'daily', time: { hour: 10, minute: 47 } }, startsAt: at(0, 10, 47) } }),
    );
    expect((await pendingFor(r.id)).map((o) => o.scheduledAt)).toEqual([at(0, 10, 47)]);
  });

  it('whitespace-only title → emptyTitle, nothing persisted', async () => {
    expect(await service.create(draft({ title: '   ' }))).toEqual({ ok: false, error: 'emptyTitle' });
    expect(await reminders.listAll()).toEqual([]);
    expect(scheduler.plans).toHaveLength(0);
  });
});

describe('markDone', () => {
  it('is idempotent on an already-done occurrence and notifies on change', async () => {
    const r = await createOk(draft());
    const id = occurrenceId(r.id, T0 + HOUR);
    const listener = jest.fn();
    const unsub = subscribe(listener);
    try {
      now = T0 + 2 * HOUR;
      await service.markDone(id);
      const o1 = await occurrences.get(id);
      const r1 = await reminders.get(r.id);
      expect(o1).toMatchObject({ status: 'done', completedAt: T0 + 2 * HOUR });
      expect(r1?.status).toBe('completed');
      expect(listener).toHaveBeenCalled();

      now = T0 + 3 * HOUR;
      await service.markDone(id);
      expect(await occurrences.get(id)).toEqual(o1);
      expect(await reminders.get(r.id)).toEqual(r1);
      expect(scheduler.last).toEqual([]);
    } finally {
      unsub();
    }
  });

  it('on a repeat completes only that occurrence and creates the next', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    await service.markDone(occurrenceId(r.id, at(0, 9)));
    expect((await occurrences.get(occurrenceId(r.id, at(0, 9))))?.status).toBe('done');
    expect((await pendingFor(r.id)).map((o) => o.scheduledAt)).toEqual([at(1, 9)]);
    expect((await reminders.get(r.id))?.status).toBe('active');
  });

  it('materializes and completes a not-yet-created future occurrence', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    const futureId = occurrenceId(r.id, at(2, 9));
    expect(await occurrences.get(futureId)).toBeNull();

    await service.markDone(futureId);
    expect(await occurrences.get(futureId)).toMatchObject({ status: 'done', completedAt: T0, scheduledAt: at(2, 9) });
    expect((await pendingFor(r.id)).map((o) => o.scheduledAt)).toEqual([at(0, 9)]);
    expect(scheduler.last.some((a) => a.id === futureId)).toBe(false);
  });

  it('done ahead on day+2, then done today → day+1 is pending and planned', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    await service.markDone(occurrenceId(r.id, at(2, 9)));
    await service.markDone(occurrenceId(r.id, at(0, 9)));
    expect((await pendingFor(r.id)).map((o) => o.scheduledAt)).toEqual([at(1, 9)]);
    const planned = scheduler.last.map((a) => a.occurrenceScheduledAt);
    expect(planned[0]).toBe(at(1, 9));
    expect(planned).not.toContain(at(0, 9));
    expect(planned).not.toContain(at(2, 9));
  });

  it('done ahead on day+2, then refresh on day+1 → day+1 row exists, day+2 stays done', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    await service.markDone(occurrenceId(r.id, at(2, 9)));
    now = at(1, 10);
    await service.refresh();
    expect((await pendingFor(r.id)).map((o) => o.scheduledAt)).toEqual([at(1, 9)]);
    expect((await occurrences.get(occurrenceId(r.id, at(0, 9))))?.status).toBe('missed');
    expect((await occurrences.get(occurrenceId(r.id, at(2, 9))))?.status).toBe('done');
  });

  it('ignores unknown reminders, malformed ids and times off the schedule', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    const plans = scheduler.plans.length;
    await service.markDone(occurrenceId('nope', at(1, 9)));
    await service.markDone('garbage');
    // 10:07 is 09:00 in no time zone (offsets are whole quarter hours), so it is no slot at all.
    await service.markDone(occurrenceId(r.id, at(1, 10, 7)));
    expect(await occurrences.get(occurrenceId(r.id, at(1, 10, 7)))).toBeNull();
    expect(scheduler.plans.length).toBe(plans);
  });
});

describe('markDone with an action key (native alarm Done)', () => {
  it('applies once: done, then duplicate', async () => {
    const r = await createOk(draft());
    const id = occurrenceId(r.id, T0 + HOUR);
    now = T0 + HOUR + 60_000;
    expect(await service.markDone(id, { actionKey: 'alarm:d1' })).toBe('done');
    const o1 = await occurrences.get(id);
    expect(o1).toMatchObject({ status: 'done', completedAt: now });
    now += HOUR;
    expect(await service.markDone(id, { actionKey: 'alarm:d1' })).toBe('duplicate');
    expect(await occurrences.get(id)).toEqual(o1);
  });

  it('a settled occurrence is ignored but its key is recorded and it is dismissed', async () => {
    const r = await createOk(draft());
    const id = occurrenceId(r.id, T0 + HOUR);
    now = T0 + HOUR + 60_000;
    await service.skip(id); // one-time: no-op, stays pending
    await service.markDone(id);
    scheduler.presented = [id];
    expect(await service.markDone(id, { actionKey: 'alarm:d2' })).toBe('ignored');
    expect(scheduler.lastDismissed).toEqual([id]);
    expect(await service.markDone(id, { actionKey: 'alarm:d2' })).toBe('duplicate');
  });

  it('without a key it reports done / ignored', async () => {
    const r = await createOk(draft());
    const id = occurrenceId(r.id, T0 + HOUR);
    expect(await service.markDone(id)).toBe('done');
    expect(await service.markDone(id)).toBe('ignored');
  });
});

describe('plan carries the snooze count', () => {
  it('a snoozed occurrence is planned with its count; a lookahead slot with 0', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    const id = occurrenceId(r.id, at(0, 9));
    now = at(0, 9);
    await service.snooze(id);
    expect(scheduler.last.find((a) => a.id === id)?.snoozeCount).toBe(1);
    expect(scheduler.last.filter((a) => a.id !== id).every((a) => a.snoozeCount === 0)).toBe(true);
  });
});

describe('snooze', () => {
  it('increments snoozeCount and moves fireAt in the plan', async () => {
    const r = await createOk(draft({ snoozeMinutes: 15 }));
    const id = occurrenceId(r.id, T0 + HOUR);
    now = T0 + HOUR;
    await service.snooze(id);
    expect(await occurrences.get(id)).toMatchObject({ snoozeCount: 1, fireAt: T0 + HOUR + 15 * 60_000, status: 'pending' });
    expect(scheduler.last.map((a) => a.fireAt)).toEqual([T0 + HOUR + 15 * 60_000]);

    await service.snooze(id);
    expect((await occurrences.get(id))?.snoozeCount).toBe(2);
  });
});

describe('snooze before the alert fired', () => {
  it('one-time 18:00 snoozed at 14:00 → plan [18:10], nothing at 14:10', async () => {
    const r = await createOk(draft({ schedule: { type: 'once', dueAt: at(0, 18) }, snoozeMinutes: 10 }));
    now = at(0, 14);
    await service.snooze(occurrenceId(r.id, at(0, 18)));
    expect(scheduler.last.map((a) => a.fireAt)).toEqual([at(0, 18, 10)]);
    expect(scheduler.last.some((a) => a.fireAt === at(0, 14, 10))).toBe(false);
  });
});

describe('presented notifications: only settled occurrences lose their banner', () => {
  it('(a) a lookahead slot of another reminder with no row survives markDone(A); (b) A is dismissed', async () => {
    const a = await createOk(draft({ title: 'A', schedule: { type: 'once', dueAt: at(0, 9) } }));
    const c = await createOk(draft({ title: 'C', schedule: daily9 }));
    const aId = occurrenceId(a.id, at(0, 9));
    // C's day+1 slot rang from the lookahead plan; only C's day-0 row exists.
    const cLookahead = occurrenceId(c.id, at(1, 9));
    expect(await occurrences.get(cLookahead)).toBeNull();
    now = at(1, 9, 5);
    scheduler.presented = [aId, cLookahead, 'garbage', occurrenceId('unknown-reminder', at(1, 9))];
    await service.markDone(aId);
    expect(scheduler.lastDismissed).toEqual([aId]);
  });

  it('(c) a banner of a deleted reminder is dismissed', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    const id = occurrenceId(r.id, at(0, 9));
    now = at(0, 10);
    scheduler.presented = [id, occurrenceId(r.id, at(1, 9))];
    await service.deleteReminder(r.id);
    expect(scheduler.lastDismissed).toEqual([id, occurrenceId(r.id, at(1, 9))].sort());
  });

  it('(d) a snoozed occurrence whose re-ring is still ahead is dismissed; one that re-rang is kept', async () => {
    const r = await createOk(draft({ schedule: { type: 'once', dueAt: at(0, 9) } }));
    const id = occurrenceId(r.id, at(0, 9));
    now = at(0, 9, 1);
    scheduler.presented = [id];
    await service.refresh();
    expect(scheduler.lastDismissed).toEqual([]); // fired, still open
    await service.snooze(id);
    expect(scheduler.lastDismissed).toEqual([id]);
    now = at(0, 9, 12); // re-rang at 09:11
    await service.refresh();
    expect(scheduler.lastDismissed).toEqual([]);
  });

  it('an ignored native snooze (settled occurrence) still reschedules, dismissing it', async () => {
    const r = await createOk(draft({ schedule: { type: 'once', dueAt: at(0, 9) } }));
    const id = occurrenceId(r.id, at(0, 9));
    now = at(0, 9, 1);
    await service.markDone(id);
    scheduler.presented = [id];
    const before = scheduler.dismissals.length;
    expect(await service.snooze(id, { actionKey: 'alarm:z' })).toBe('ignored');
    expect(scheduler.dismissals.length).toBe(before + 1);
    expect(scheduler.lastDismissed).toEqual([id]);
    expect(scheduler.last.map((p) => p.id)).not.toContain(id);
  });

  it('a missed row and a skipped row are dismissed', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    const day0 = occurrenceId(r.id, at(0, 9));
    now = at(1, 10); // day 0 becomes missed on refresh
    scheduler.presented = [day0];
    await service.refresh();
    expect(scheduler.lastDismissed).toEqual([day0]);
    const day1 = occurrenceId(r.id, at(1, 9));
    scheduler.presented = [day1];
    await service.skip(day1);
    expect(scheduler.lastDismissed).toEqual([day1]);
  });
});

describe('skip', () => {
  it('on a daily reminder skips that occurrence and creates the next day', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    const id = occurrenceId(r.id, at(0, 9));
    await service.skip(id);
    expect((await occurrences.get(id))?.status).toBe('skipped');
    expect((await pendingFor(r.id)).map((o) => o.scheduledAt)).toEqual([at(1, 9)]);
    expect(scheduler.last.some((a) => a.id === id)).toBe(false);
  });

  it('a skipped upcoming occurrence shows in History at once', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    const id = occurrenceId(r.id, at(0, 9));
    now = T0 + 10 * MIN; // before its 09:00 slot
    await service.skip(id);
    expect((await occurrences.get(id))?.completedAt).toBe(now);
    const history = await settledHistory();
    expect(history.map((h) => [h.occurrence.id, h.occurrence.status])).toEqual([[id, 'skipped']]);
  });

  it('is a no-op on a one-time occurrence', async () => {
    const r = await createOk(draft());
    const id = occurrenceId(r.id, T0 + HOUR);
    const plans = scheduler.plans.length;
    await service.skip(id);
    expect((await occurrences.get(id))?.status).toBe('pending');
    expect(scheduler.plans.length).toBe(plans);
  });
});

describe('update', () => {
  it('changing a repeat time removes the old time from the plan', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    expect(scheduler.last.some((a) => new Date(a.fireAt).getHours() === 9)).toBe(true);

    const res = await service.update(r.id, draft({
      schedule: { type: 'repeat', rule: { kind: 'daily', time: { hour: 18, minute: 30 } }, startsAt: 0 },
    }));
    if (!res.ok) throw new Error(res.error);
    expect(res.value.schedule).toMatchObject({ type: 'repeat', startsAt: T0 });

    expect(scheduler.last.length).toBeGreaterThan(0);
    expect(scheduler.last.every((a) => new Date(a.fireAt).getHours() === 18)).toBe(true);
    expect((await pendingFor(r.id)).map((o) => o.scheduledAt)).toEqual([at(0, 18, 30)]);
  });

  const every2At16 = (startsAt: number): Schedule => ({
    type: 'repeat',
    rule: { kind: 'everyNDays', interval: 2, time: { hour: 16, minute: 0 } },
    startsAt,
  });

  it('daily → every 2 days from tomorrow 16:00, edited at 14:00 → starts tomorrow, not today', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    now = at(0, 14);
    const res = await service.update(r.id, draft({ schedule: every2At16(at(1, 16)) }));
    if (!res.ok) throw new Error(res.error);
    expect(res.value.schedule).toMatchObject({ startsAt: at(1, 16) });
    expect((await pendingFor(r.id)).map((o) => o.scheduledAt)).toEqual([at(1, 16)]);
    expect(scheduler.last[0].fireAt).toBe(at(1, 16));
    expect(scheduler.last.some((a) => a.fireAt === at(0, 16))).toBe(false);
  });

  it('an unchanged every-N edit keeps its anchor (the VM sends the next occurrence as startsAt)', async () => {
    const r = await createOk(draft({ schedule: every2At16(at(0, 16)) }));
    now = at(1, 10);
    const res = await service.update(r.id, draft({ title: 'Renamed', schedule: every2At16(at(2, 16)) }));
    if (!res.ok) throw new Error(res.error);
    expect(res.value.schedule).toMatchObject({ startsAt: at(0, 16) });
    expect((await pendingFor(r.id)).map((o) => o.scheduledAt)).toEqual([at(0, 16)]);
  });

  it('changing only the start day of an every-N reminder is applied', async () => {
    const r = await createOk(draft({ schedule: every2At16(at(0, 16)) }));
    now = at(1, 10);
    const res = await service.update(r.id, draft({ schedule: every2At16(at(1, 16)) }));
    if (!res.ok) throw new Error(res.error);
    expect(res.value.schedule).toMatchObject({ startsAt: at(1, 16) });
    expect((await pendingFor(r.id)).map((o) => o.scheduledAt)).toEqual([at(1, 16)]);
    expect(scheduler.last.map((a) => a.fireAt).slice(0, 2)).toEqual([at(1, 16), at(3, 16)]);
  });

  it('moving an overdue one-time reminder leaves exactly one pending row', async () => {
    const r = await createOk(draft());
    now = T0 + 2 * HOUR; // overdue
    await service.update(r.id, draft({ schedule: { type: 'once', dueAt: T0 + 5 * HOUR } }));
    expect((await pendingFor(r.id)).map((o) => o.scheduledAt)).toEqual([T0 + 5 * HOUR]);
    expect(scheduler.last.map((a) => a.fireAt)).toEqual([T0 + 5 * HOUR]);
  });

  it('title-only edits keep occurrences (snooze state survives)', async () => {
    const r = await createOk(draft());
    const id = occurrenceId(r.id, T0 + HOUR);
    now = T0 + HOUR;
    await service.snooze(id);
    const res = await service.update(r.id, draft({ title: 'Renamed' }));
    if (!res.ok) throw new Error(res.error);
    expect(res.value.title).toBe('Renamed');
    expect(await occurrences.get(id)).toMatchObject({ snoozeCount: 1, deletedAt: null });
    expect(scheduler.last[0]).toMatchObject({ title: 'Renamed', fireAt: T0 + HOUR + 10 * 60_000 });
  });

  it('validates title and existence', async () => {
    const r = await createOk(draft());
    expect(await service.update(r.id, draft({ title: ' ' }))).toEqual({ ok: false, error: 'emptyTitle' });
    expect(await service.update('missing', draft())).toEqual({ ok: false, error: 'notFound' });
  });
});

describe('stopRepeating / deleteReminder', () => {
  it('stopRepeating keeps the next occurrence (one-time at that time) and cancels every later alert', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    const next = occurrenceId(r.id, at(0, 9));
    expect(scheduler.last.filter((a) => a.reminderId === r.id).length).toBeGreaterThan(1);
    await db.runAsync('DELETE FROM sync_outbox');

    now = T0 + 5 * MIN;
    await service.stopRepeating(r.id);

    const stored = await reminders.get(r.id);
    expect(stored?.status).toBe('active');
    expect(stored?.schedule).toEqual({ type: 'once', dueAt: at(0, 9) });
    expect(stored?.updatedAt).toBe(now);
    expect((await pendingFor(r.id)).map((o) => o.id)).toEqual([next]);
    expect(scheduler.last.filter((a) => a.reminderId === r.id).map((a) => a.id)).toEqual([next]);
    expect(scheduler.lastDismissed).not.toContain(next);
    // The change goes through the repositories, so it is queued for sync.
    const queued = await db.getAllAsync<{ kind: string; id: string }>('SELECT kind, id FROM sync_outbox');
    expect(queued).toContainEqual({ kind: 'reminder', id: r.id });

    // Later reconciles never plan another day; Done on the kept one completes the reminder.
    now = at(0, 9, 30);
    await service.refresh();
    expect((await pendingFor(r.id)).map((o) => o.id)).toEqual([next]);
    await service.markDone(next);
    expect((await reminders.get(r.id))?.status).toBe('completed');
    expect(await pendingFor(r.id)).toEqual([]);
    expect(scheduler.last.filter((a) => a.reminderId === r.id)).toEqual([]);
  });

  it('stopRepeating keeps a snoozed next occurrence with its snooze', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    const next = occurrenceId(r.id, at(0, 9));
    now = at(0, 9, 1);
    await service.snooze(next);
    await service.stopRepeating(r.id);
    const kept = await pendingFor(r.id);
    expect(kept.map((o) => [o.id, o.snoozeCount])).toEqual([[next, 1]]);
    expect(scheduler.last.filter((a) => a.reminderId === r.id).map((a) => [a.id, a.fireAt])).toEqual([
      [next, kept[0].fireAt],
    ]);
  });

  it('stopRepeating is a no-op on a one-time reminder', async () => {
    const r = await createOk(draft());
    await service.stopRepeating(r.id);
    expect((await reminders.get(r.id))?.schedule).toEqual({ type: 'once', dueAt: T0 + HOUR });
  });

  it('deleteReminder tombstones the reminder and drops it from plan and home', async () => {
    const r = await createOk(draft());
    await service.deleteReminder(r.id);
    expect(await reminders.get(r.id)).toBeNull();
    expect(await occurrences.listPending()).toEqual([]);
    expect(scheduler.last).toEqual([]);
    expect(await service.loadHomeItems()).toEqual([]);
  });
});

describe('refresh', () => {
  it('stamps rows from before zones were recorded (pending or future) with the current zone', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    const pending = (await pendingFor(r.id))[0];
    const history = makeOccurrence({
      id: occurrenceId(r.id, T0 - DAY), reminderId: r.id, scheduledAt: T0 - DAY, fireAt: T0 - DAY,
      status: 'done', completedAt: T0 - DAY, plannedTz: null,
    });
    const ahead = makeOccurrence({
      id: occurrenceId(r.id, at(2, 9)), reminderId: r.id, scheduledAt: at(2, 9), fireAt: at(2, 9),
      status: 'done', completedAt: T0, plannedTz: null,
    });
    await occurrences.upsertMany([{ ...pending, plannedTz: null }, history, ahead]);

    await service.refresh();
    expect((await occurrences.get(pending.id))?.plannedTz).toBe('Europe/Athens');
    expect((await occurrences.get(ahead.id))?.plannedTz).toBe('Europe/Athens');
    expect((await occurrences.get(history.id))?.plannedTz).toBeNull();
  });

  it('prunes history older than 90 days and keeps newer', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    const old = makeOccurrence({
      id: occurrenceId(r.id, T0 - 91 * DAY), reminderId: r.id, scheduledAt: T0 - 91 * DAY, fireAt: T0 - 91 * DAY,
      status: 'done', completedAt: T0 - 91 * DAY,
    });
    const recent = makeOccurrence({
      id: occurrenceId(r.id, T0 - 89 * DAY), reminderId: r.id, scheduledAt: T0 - 89 * DAY, fireAt: T0 - 89 * DAY,
      status: 'missed',
    });
    await occurrences.upsertMany([old, recent]);
    await service.refresh();
    expect(await occurrences.get(old.id)).toBeNull();
    expect(await occurrences.get(recent.id)).not.toBeNull();
  });

  it('reconciles: marks yesterday missed and advances when time passes', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    now = at(1, 10);
    await service.refresh();
    expect((await occurrences.get(occurrenceId(r.id, at(0, 9))))?.status).toBe('missed');
    expect((await pendingFor(r.id)).map((o) => o.scheduledAt)).toEqual([at(1, 9)]);
  });
});

describe('rule edits in the same time zone never remap', () => {
  const dailyAt = (hour: number, startsAt = 0): Schedule => ({
    type: 'repeat',
    rule: { kind: 'daily', time: { hour, minute: 0 } },
    startsAt,
  });
  const on = (month: number, day: number, hour: number) => new Date(2026, month - 1, day, hour).getTime();

  it.each([
    ['21:00 → 09:00 (winter)', 21, 9, 12],
    ['23:00 → 01:00 (winter)', 23, 1, 12],
    ['08:00 → 20:00 (winter)', 8, 20, 12],
    ['08:00 → 20:00 (summer)', 8, 20, 7],
  ])('%s with two days done ahead: the new times follow one after another', async (_, from, to, month) => {
    now = on(month, 3, 7);
    const r = await createOk(draft({ schedule: dailyAt(from, now) }));
    for (let i = 0; i < 2; i++) await service.markDone((await pendingFor(r.id))[0].id); // done ahead

    now = on(month, 3, 12);
    const res = await service.update(r.id, draft({ schedule: dailyAt(to) }));
    if (!res.ok) throw new Error(res.error);
    const first = on(month, to > 12 ? 3 : 4, to);
    expect((await pendingFor(r.id)).map((o) => o.scheduledAt)).toEqual([first]);

    // Done on the first new time: the next one is the following day, not suppressed by a done-ahead row.
    await service.markDone(occurrenceId(r.id, first));
    expect((await pendingFor(r.id)).map((o) => o.scheduledAt)).toEqual([first + DAY]);
  });

  it("a Done for the old 10:00 after an edit to 11:00 is ignored; today's 11:00 stays pending", async () => {
    const r = await createOk(draft({ schedule: dailyAt(10, T0) }));
    now = at(0, 8, 30);
    const res = await service.update(r.id, draft({ schedule: dailyAt(11) }));
    if (!res.ok) throw new Error(res.error);

    now = at(0, 10, 1); // the old 10:00 alarm rang before the edit reached native; its Done drains now
    await service.markDone(occurrenceId(r.id, at(0, 10)));
    expect(await occurrences.get(occurrenceId(r.id, at(0, 10)))).toMatchObject({ deletedAt: expect.any(Number) });
    expect((await pendingFor(r.id)).map((o) => [o.scheduledAt, o.status])).toEqual([[at(0, 11), 'pending']]);
    expect((await service.loadReminderOccurrences(r.id)).filter((o) => o.status === 'done')).toEqual([]);
  });
});

describe('stale ids never borrow a historical zone', () => {
  afterEach(() => resetTimeZone());

  it('London row in history, edit 10:00 → 08:00 in Athens: a stale 10:00 Done is ignored', async () => {
    const daily10: Schedule = { type: 'repeat', rule: { kind: 'daily', time: { hour: 10, minute: 0 } }, startsAt: 0 };
    // Planned while in London: Dec 2 10:00 London = 12:00 Athens, done there.
    setTimeZone('Europe/London');
    now = Date.UTC(2026, 11, 2, 7);
    const r = await createOk(draft({ schedule: daily10 }));
    await service.markDone(occurrenceId(r.id, Date.UTC(2026, 11, 2, 10)));
    resetTimeZone();

    // Back in Athens: the series moves to 10:00 Athens; at 09:05 it is edited to 08:00.
    now = at(0, 9);
    await service.refresh();
    expect((await pendingFor(r.id)).map((o) => o.scheduledAt)).toEqual([at(0, 10)]);
    now = at(0, 9, 5);
    const res = await service.update(r.id, draft({ schedule: { ...daily10, rule: { kind: 'daily', time: { hour: 8, minute: 0 } } } }));
    if (!res.ok) throw new Error(res.error);
    expect((await pendingFor(r.id)).map((o) => o.scheduledAt)).toEqual([at(1, 8)]);

    // Tomorrow's old 10:00 alarm (a lookahead planned in Athens) still rang; its Done drains now. In
    // London that time reads 08:00 — it must not borrow the history row's zone and complete 08:00.
    now = at(1, 10, 1);
    await service.markDone(occurrenceId(r.id, at(1, 10)));
    expect((await pendingFor(r.id)).map((o) => [o.scheduledAt, o.status])).toEqual([[at(1, 8), 'pending']]);
    const done = (await service.loadReminderOccurrences(r.id)).filter((o) => o.status === 'done');
    expect(done.map((o) => o.scheduledAt)).toEqual([Date.UTC(2026, 11, 2, 10)]);
  });
});

describe('time-zone change (Athens → London)', () => {
  // Daily 10:00 created in Athens: 10:00 Athens = 08:00 UTC; in London it is 10:00 UTC.
  const Z = (d: number, h: number, min = 0) => Date.UTC(2026, 11, d, h, min);
  const daily10: Schedule = { type: 'repeat', rule: { kind: 'daily', time: { hour: 10, minute: 0 } }, startsAt: T0 };

  afterEach(() => resetTimeZone());

  async function rows(id: string) {
    return (await service.loadReminderOccurrences(id)).map((o) => [o.scheduledAt, o.status]);
  }

  it('a Done drained for a slot planned in Athens (no row) completes its London slot', async () => {
    const r = await createOk(draft({ schedule: daily10 }));
    const planned = occurrenceId(r.id, Z(4, 8)); // tomorrow's lookahead alarm, planned in Athens
    expect(scheduler.last.map((a) => a.id)).toContain(planned);

    setTimeZone('Europe/London');
    now = Z(4, 8, 5); // the old alarm rang at 08:00 London; Done is drained before any refresh
    await service.markDone(planned);

    // Yesterday's row stands for yesterday's London slot: overdue until today's 10:00 London.
    expect(await rows(r.id)).toEqual([
      [Z(3, 8), 'pending'],
      [Z(4, 10), 'done'],
    ]);
  });

  it('a Done drained for a slot whose London slot was deleted from History is ignored (no revival)', async () => {
    const r = await createOk(draft({ schedule: daily10 }));
    const planned = occurrenceId(r.id, Z(4, 8)); // tomorrow's lookahead alarm, planned in Athens

    setTimeZone('Europe/London');
    now = Z(4, 8, 5);
    const gone = makeOccurrence({
      id: occurrenceId(r.id, Z(4, 10)), reminderId: r.id, scheduledAt: Z(4, 10), fireAt: Z(4, 10),
      status: 'done', completedAt: now - 1000, deletedAt: now - 500, updatedAt: now - 500, plannedTz: 'Europe/London',
    });
    await occurrences.upsertMany([gone]);
    expect(await service.markDone(planned)).toBe('ignored');
    expect((await occurrences.get(gone.id))?.deletedAt).not.toBeNull();
  });

  it('a Done for a row that moved to its London slot completes the moved row', async () => {
    const r = await createOk(draft({ schedule: daily10 }));
    const old = occurrenceId(r.id, Z(3, 8));

    setTimeZone('Europe/London');
    now = Z(3, 7);
    await service.refresh();
    expect(await rows(r.id)).toEqual([[Z(3, 10), 'pending']]);

    await service.markDone(old);
    expect(await rows(r.id)).toEqual([
      [Z(3, 10), 'done'],
      [Z(4, 10), 'pending'],
    ]);
  });
});

describe('countCreated', () => {
  it('counts reminders ever created, so deleting one does not lower it', async () => {
    expect(await service.countCreated()).toBe(0);
    const a = await createOk(draft({ title: 'A' }));
    await createOk(draft({ title: 'B', schedule: daily9 }));
    await service.deleteReminder(a.id);
    expect(await service.countCreated()).toBe(2);
  });
});

describe('loaders', () => {
  it('home has pending and done-today; history has settled ones incl. completed reminders, and overdue open ones', async () => {
    const once = await createOk(draft({ title: 'Once' }));
    const rep = await createOk(draft({ title: 'Daily', schedule: daily9 }));
    now = T0 + 2 * HOUR;
    await service.markDone(occurrenceId(once.id, T0 + HOUR));

    const home = await service.loadHomeItems();
    expect(home.map((i) => `${i.reminder.title}:${i.occurrence.status}`).sort()).toEqual([
      'Daily:pending',
      'Once:done',
    ]);
    const history = await service.loadHistoryItems();
    // Daily's 09:00 has passed without Done: History lists it as missed while it is still open.
    expect(history.map((i) => `${i.reminder.title}:${i.occurrence.status}`).sort()).toEqual([
      'Daily:pending',
      'Once:done',
    ]);
    expect(history.find((i) => i.reminder.title === 'Once')?.reminder.status).toBe('completed');
    expect(await service.get(rep.id)).toMatchObject({ title: 'Daily' });
  });
});

describe('loadHistoryItems — future rows', () => {
  it('includes done-early rows (by completion time)', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    await service.markDone(occurrenceId(r.id, at(2, 9))); // done ahead
    now = at(0, 10);
    await service.markDone(occurrenceId(r.id, at(0, 9)));
    const history = await settledHistory();
    expect(history.map((i) => i.occurrence.scheduledAt)).toEqual([at(2, 9), at(0, 9)]);
  });

  it('excludes a future occurrence that is neither done nor skipped', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    const missedAhead = makeOccurrence({
      id: occurrenceId(r.id, at(2, 9)), reminderId: r.id, scheduledAt: at(2, 9), fireAt: at(2, 9),
      status: 'missed',
    });
    await occurrences.upsertMany([missedAhead]);
    expect((await service.loadHistoryItems()).map((h) => h.occurrence.id)).not.toContain(missedAhead.id);
  });

  it('includes open reminders, which History lists as missed once their time has passed', async () => {
    const r = await createOk(draft());
    const id = occurrenceId(r.id, T0 + HOUR);
    const history = await service.loadHistoryItems();
    expect(history.map((h) => [h.occurrence.id, h.occurrence.status])).toEqual([[id, 'pending']]);
  });

  it('includes an occurrence skipped ahead of time', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    const id = occurrenceId(r.id, at(2, 9));
    await service.skip(id);
    expect((await settledHistory()).map((h) => h.occurrence.id)).toEqual([id]);
  });
});

describe('loadReminderOccurrences', () => {
  it('returns only live rows of that reminder, oldest first', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    const other = await createOk(draft({ title: 'Other' }));
    const done = makeOccurrence({
      id: occurrenceId(r.id, T0 - DAY), reminderId: r.id, scheduledAt: T0 - DAY, fireAt: T0 - DAY,
      status: 'done', completedAt: T0 - DAY,
    });
    const tomb = makeOccurrence({
      id: occurrenceId(r.id, T0 - 2 * DAY), reminderId: r.id, scheduledAt: T0 - 2 * DAY, fireAt: T0 - 2 * DAY,
      status: 'missed', deletedAt: T0,
    });
    await occurrences.upsertMany([done, tomb]);
    const rows = await service.loadReminderOccurrences(r.id);
    expect(rows.every((o) => o.reminderId === r.id && o.deletedAt === null)).toBe(true);
    expect(rows.map((o) => o.id)).toContain(done.id);
    expect(rows.map((o) => o.id)).not.toContain(tomb.id);
    expect(rows.map((o) => o.scheduledAt)).toEqual([...rows.map((o) => o.scheduledAt)].sort((a, b) => a - b));
    expect(rows.some((o) => o.reminderId === other.id)).toBe(false);
  });
});

describe('I/O boundaries and serialization', () => {
  it('a scheduler failure is reported but does not fail the mutation', async () => {
    const spy = jest.spyOn(telemetry, 'captureException');
    scheduler.fail = true;
    const r = await createOk(draft());
    expect(await reminders.get(r.id)).not.toBeNull();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('a failing op does not block later ones', async () => {
    const spy = jest.spyOn(reminders, 'upsert').mockRejectedValueOnce(new Error('disk'));
    const first = service.create(draft({ title: 'A' }));
    const second = service.create(draft({ title: 'B' }));
    await expect(first).rejects.toThrow('disk');
    await expect(second).resolves.toMatchObject({ ok: true });
    spy.mockRestore();
  });

  it('a failed write rolls back the whole mutation and still reschedules', async () => {
    const r = await createOk(draft());
    const plans = scheduler.plans.length;
    const spy = jest.spyOn(reminders, 'upsert').mockRejectedValueOnce(new Error('disk'));
    await expect(
      service.update(r.id, draft({ schedule: { type: 'once', dueAt: T0 + 5 * HOUR } })),
    ).rejects.toThrow('disk');
    spy.mockRestore();
    // softDeleteFuturePending and the new occurrence were rolled back with the reminder write
    expect((await pendingFor(r.id)).map((o) => o.scheduledAt)).toEqual([T0 + HOUR]);
    expect(await occurrences.get(occurrenceId(r.id, T0 + 5 * HOUR))).toBeNull();
    expect(scheduler.plans.length).toBe(plans + 1);
    expect(scheduler.last.map((a) => a.fireAt)).toEqual([T0 + HOUR]);
  });

  it('runs operations one at a time', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const orig = scheduler.apply.bind(scheduler);
    scheduler.apply = async (plan, dismiss) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((res) => setTimeout(res, 5));
      await orig(plan, dismiss);
      inFlight--;
    };
    const r = await createOk(draft({ schedule: daily9 }));
    const id = occurrenceId(r.id, at(0, 9));
    await Promise.all([service.snooze(id), service.markDone(id), service.refresh(), service.snooze(id)]);
    expect(maxInFlight).toBe(1);
    // snooze → done → refresh → snooze on done is a no-op
    expect(await occurrences.get(id)).toMatchObject({ status: 'done', snoozeCount: 1 });
  });
});

describe('exclusive', () => {
  it('runs after an in-flight mutation without rescheduling or notifying', async () => {
    let release!: () => void;
    const held = new Promise<void>((res) => (release = res));
    const order: string[] = [];
    const orig = scheduler.apply.bind(scheduler);
    scheduler.apply = async (plan, dismiss) => {
      await held;
      await orig(plan, dismiss);
      order.push('create rescheduled');
    };
    const create = createOk(draft());
    const read = service.exclusive(async () => {
      order.push('exclusive');
      return 42;
    });
    await new Promise((res) => setImmediate(res));
    expect(order).toEqual([]);
    release();
    await create;
    scheduler.apply = orig;
    const plans = scheduler.plans.length;
    const changed = jest.fn();
    const unsubscribe = subscribe(changed);
    expect(await read).toBe(42);
    unsubscribe();
    expect(order).toEqual(['create rescheduled', 'exclusive']);
    expect(scheduler.plans.length).toBe(plans);
    expect(changed).not.toHaveBeenCalled();
  });
});

describe('applyRemote', () => {
  const outbox = () => new SyncRepository(db).pendingOutbox(100);

  it('applies newer remote rows without queuing them, reconciles active reminders and queues that output', async () => {
    const remote = makeReminder({ id: 'rr', title: 'From the cloud', schedule: daily9, createdAt: T0 - DAY, updatedAt: T0 - DAY });
    const changed = jest.fn();
    const unsubscribe = subscribe(changed);

    expect(await service.applyRemote({ reminders: [remote], occurrences: [] })).toBe(1);
    unsubscribe();

    expect(await reminders.get('rr')).toEqual(remote);
    const pending = await occurrences.listPending();
    expect(pending.map((o) => o.id)).toEqual([occurrenceId('rr', at(0, 9))]);
    // The remote reminder is not echoed; the occurrence reconcile created is a local change.
    expect(await outbox()).toEqual([expect.objectContaining({ kind: 'occurrence', id: occurrenceId('rr', at(0, 9)) })]);
    expect(scheduler.last.map((a) => a.id)).toContain(occurrenceId('rr', at(0, 9)));
    expect(changed).toHaveBeenCalled();
  });

  it('keeps a newer local row and counts only applied rows', async () => {
    const r = await createOk(draft({ title: 'Local' }));
    const stale = { ...r, title: 'Older remote', updatedAt: r.updatedAt - 1 };
    expect(await service.applyRemote({ reminders: [stale], occurrences: [] })).toBe(0);
    expect((await reminders.get(r.id))?.title).toBe('Local');
  });

  it('does not reconcile a remote reminder that is not active', async () => {
    const stopped = makeReminder({ id: 'rs', schedule: daily9, status: 'stopped', updatedAt: T0 });
    const deleted = makeReminder({ id: 'rd', schedule: daily9, deletedAt: T0, updatedAt: T0 });
    expect(await service.applyRemote({ reminders: [stopped, deleted], occurrences: [] })).toBe(2);
    expect(await occurrences.listForReminder('rs')).toEqual([]);
    expect(await occurrences.listForReminder('rd')).toEqual([]);
    expect(await outbox()).toEqual([]);
  });

  it('dismisses the alert of an occurrence the remote settled', async () => {
    const r = await createOk(draft());
    const id = occurrenceId(r.id, T0 + HOUR);
    const done = { ...(await occurrences.get(id))!, status: 'done' as const, completedAt: T0 + MIN, updatedAt: T0 + MIN };
    now = T0 + 2 * MIN;
    await service.applyRemote({ reminders: [], occurrences: [done] });
    expect(scheduler.last.map((a) => a.id)).not.toContain(id);
    expect(scheduler.lastDismissed).toContain(id);
    // Reconcile completed the one-time reminder: a local change, queued.
    expect((await reminders.getIncludingDeleted(r.id))?.status).toBe('completed');
    expect(await outbox()).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'reminder', id: r.id })]));
  });

  it('another device stopped repeating: the late-arriving one-time reminder tombstones the leftover next-day row', async () => {
    // This device still has the daily series and reconciles past the kept slot before pulling.
    const r = await createOk(draft({ schedule: daily9 }));
    const kept = occurrenceId(r.id, at(0, 9));
    const nextDay = occurrenceId(r.id, at(1, 9));
    now = at(0, 9, 30);
    await service.refresh(); // still pending (the next day is not due yet)
    now = at(1, 9, 30);
    await service.refresh(); // kept slot closed as missed; next-day row pending
    expect((await pendingFor(r.id)).map((o) => o.id)).toEqual([nextDay]);
    await db.runAsync('DELETE FROM sync_outbox');

    // The other device turned it one-time at the kept slot.
    const once = { ...r, schedule: { type: 'once' as const, dueAt: at(0, 9) }, updatedAt: at(0, 9, 5) };
    await service.applyRemote({ reminders: [once], occurrences: [] });

    expect(await pendingFor(r.id)).toEqual([]);
    expect((await occurrences.get(nextDay))?.deletedAt).toBe(now);
    expect(scheduler.last.filter((a) => a.reminderId === r.id)).toEqual([]);
    expect(scheduler.lastDismissed).toContain(nextDay);
    // The tombstone is a local change, queued for sync so the other device drops it too.
    expect(await outbox()).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'occurrence', id: nextDay })]));
    expect((await occurrences.get(kept))?.status).toBe('missed'); // its history stays
  });

  it('rolls back the whole apply when reconcile fails', async () => {
    const remote = makeReminder({ id: 'rr', schedule: daily9, updatedAt: T0 });
    const spy = jest.spyOn(OccurrenceRepository.prototype, 'upsertMany').mockRejectedValueOnce(new Error('disk'));
    await expect(service.applyRemote({ reminders: [remote], occurrences: [] })).rejects.toThrow('disk');
    spy.mockRestore();
    expect(await reminders.getIncludingDeleted('rr')).toBeNull();
    expect(await db.getFirstAsync<{ applying_remote: number }>('SELECT applying_remote FROM sync_flags')).toEqual({ applying_remote: 0 });
  });
});

describe('note links', () => {
  it('create stores the noteId; update keeps it', async () => {
    const r = await createOk(draft({ noteId: 'n1' }));
    expect(r.noteId).toBe('n1');
    expect((await reminders.get(r.id))?.noteId).toBe('n1');
    now = T0 + MIN;
    const res = await service.update(r.id, draft({ title: 'Edited', noteId: 'other' }));
    expect(res.ok && res.value.noteId).toBe('n1');
    expect((await reminders.get(r.id))?.noteId).toBe('n1');
  });

  it('create without a noteId stores null', async () => {
    const r = await createOk(draft());
    expect(r.noteId).toBeNull();
  });

  it('done and stop repeating keep the link', async () => {
    const r = await createOk(draft({ noteId: 'n1', schedule: daily9 }));
    await service.markDone(occurrenceId(r.id, at(0, 9)));
    await service.stopRepeating(r.id);
    expect((await reminders.get(r.id))?.noteId).toBe('n1');
  });

  it('a newer remote change from an older app (no link field) keeps the local link', async () => {
    const r = await createOk(draft({ noteId: 'n1' }));
    const remote = { ...r, title: 'From the cloud', noteId: undefined, updatedAt: r.updatedAt + 1 };
    expect(await service.applyRemote({ reminders: [remote], occurrences: [] })).toBe(1);
    expect(await reminders.get(r.id)).toMatchObject({ title: 'From the cloud', noteId: 'n1' });
  });

  it('a newer remote change with an explicit null link unlinks', async () => {
    const r = await createOk(draft({ noteId: 'n1' }));
    const remote = { ...r, title: 'From the cloud', noteId: null, updatedAt: r.updatedAt + 1 };
    expect(await service.applyRemote({ reminders: [remote], occurrences: [] })).toBe(1);
    expect(await reminders.get(r.id)).toMatchObject({ title: 'From the cloud', noteId: null });
  });

  it('loadNoteReminders lists the note reminders newest first with their states', async () => {
    await createOk(draft({ title: 'Older', noteId: 'n1' }));
    now = T0 + MIN;
    const kept = await createOk(draft({ title: 'Kept', noteId: 'n1', schedule: { ...daily9, startsAt: now } }));
    await service.stopRepeating(kept.id);
    now = T0 + 2 * MIN;
    const done = await createOk(draft({ title: 'Done', noteId: 'n1', schedule: { type: 'once', dueAt: T0 + 2 * HOUR } }));
    now = T0 + 3 * MIN;
    await service.markDone(occurrenceId(done.id, T0 + 2 * HOUR));
    await createOk(draft({ title: 'Other note', noteId: 'n2' }));
    const gone = await createOk(draft({ title: 'Deleted', noteId: 'n1' }));
    await service.deleteReminder(gone.id);

    const list = await service.loadNoteReminders('n1');
    expect(list.map((x) => x.reminder.title)).toEqual(['Done', 'Kept', 'Older']);
    expect(list.map((x) => x.state)).toEqual([
      { kind: 'done', at: T0 + 3 * MIN },
      { kind: 'upcoming', at: at(0, 9) },
      { kind: 'upcoming', at: T0 + HOUR },
    ]);
  });

  it('loadNoteIdsWithUpcoming returns the notes with an upcoming reminder', async () => {
    await createOk(draft({ noteId: 'n1' }));
    const done = await createOk(draft({ noteId: 'n2' }));
    await service.markDone(occurrenceId(done.id, T0 + HOUR));
    await createOk(draft());
    expect(await service.loadNoteIdsWithUpcoming()).toEqual(new Set(['n1']));
  });

  describe('unlinkNote', () => {
    const outbox = () => new SyncRepository(db).pendingOutbox(100);
    const flag = async () =>
      (await db.getFirstAsync<{ applying_remote: number }>('SELECT applying_remote FROM sync_flags WHERE id = 1'))
        ?.applying_remote;

    it('clears the link locally only and notifies', async () => {
      const r = await createOk(draft({ noteId: 'n1' }));
      await new SyncRepository(db).ack(await outbox());
      const changed = jest.fn();
      const unsubscribe = subscribe(changed);
      const plans = scheduler.plans.length;
      await service.unlinkNote('n1');
      unsubscribe();
      expect(await reminders.get(r.id)).toEqual({ ...r, noteId: null });
      expect(await outbox()).toEqual([]);
      expect(await flag()).toBe(0);
      expect(changed).toHaveBeenCalledTimes(1);
      expect(scheduler.plans.length).toBe(plans);
    });

    it('does not notify when no reminder was linked', async () => {
      await createOk(draft());
      const changed = jest.fn();
      const unsubscribe = subscribe(changed);
      await service.unlinkNote('n1');
      unsubscribe();
      expect(changed).not.toHaveBeenCalled();
    });

    it.each([0, 1, 2, 3, 5, 8])('an edit and a Done started alongside (offset %d) still sync', async (ticks) => {
      const a = await createOk(draft({ title: 'A', noteId: 'n1' }));
      const b = await createOk(draft({ title: 'B', noteId: 'n1' }));
      await new SyncRepository(db).ack(await outbox());
      const unlink = service.unlinkNote('n1');
      for (let i = 0; i < ticks; i++) await Promise.resolve();
      const edit = service.update(a.id, draft({ title: 'A2' }));
      const done = service.markDone(occurrenceId(b.id, T0 + HOUR));
      const settled = await Promise.allSettled([unlink, edit, done]);
      expect(settled.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled', 'fulfilled']);
      const queued = (await outbox()).filter((e) => e.kind === 'reminder').map((e) => e.id);
      expect(queued).toEqual(expect.arrayContaining([a.id, b.id]));
      expect((await reminders.get(a.id))?.noteId).toBeNull();
      expect((await reminders.getIncludingDeleted(b.id))?.noteId).toBeNull();
      expect(await flag()).toBe(0);
    });
  });
});

describe('settled tombstones', () => {
  it('markDone on a settled tombstone is ignored and does not bring the entry back', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    const [first] = await pendingFor(r.id);
    now = at(0, 10);
    await occurrences.upsertMany([{ ...first, status: 'skipped', deletedAt: now, updatedAt: now }]);
    expect(await service.markDone(first.id)).toBe('ignored');
    expect((await settledHistory()).map((h) => h.occurrence.id)).not.toContain(first.id);
  });
});

describe('bulk', () => {
  const once = (h: number) => draft({ schedule: { type: 'once', dueAt: at(0, h) } });

  it('markDoneMany completes missed and pending rows, ignores done ones, returns only what changed', async () => {
    const a = await createOk(draft({ schedule: daily9 }));
    const b = await createOk(once(9));
    now = at(1, 10); // a: Dec 3 09:00 is missed by now; b: open (pending, overdue)
    await service.refresh();
    const [bOcc] = await pendingFor(b.id);
    await service.markDone(bOcc.id);
    const aMissed = (await occurrences.listForReminder(a.id)).find((o) => o.status === 'missed')!;
    const snap = await service.markDoneMany([aMissed.id, bOcc.id]);
    expect(snap.reminders.map((r) => r.id)).toEqual([a.id]);
    expect((await occurrences.get(aMissed.id))?.status).toBe('done');
  });

  it('markDoneMany re-plans once', async () => {
    const ids: string[] = [];
    for (const h of [9, 10, 11]) {
      const r = await createOk(once(h));
      ids.push((await pendingFor(r.id))[0].id);
    }
    const before = scheduler.plans.length;
    await service.markDoneMany(ids);
    expect(scheduler.plans.length).toBe(before + 1);
  });

  it('restore after markDoneMany brings back pending and drops the created next row', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    const [first] = await pendingFor(r.id);
    const snap = await service.markDoneMany([first.id]);
    const [next] = await pendingFor(r.id);
    expect(next.scheduledAt).toBe(at(1, 9));
    now += MIN;
    await service.restore(snap);
    expect((await occurrences.get(first.id))?.status).toBe('pending');
    expect((await occurrences.get(next.id))?.deletedAt).not.toBeNull();
    expect((await pendingFor(r.id)).map((o) => o.id)).toEqual([first.id]);
  });

  it("snoozeMany uses each reminder's own snoozeMinutes", async () => {
    const a = await createOk(draft({ schedule: { type: 'once', dueAt: at(0, 8) }, snoozeMinutes: 10 }));
    const b = await createOk(draft({ schedule: { type: 'once', dueAt: at(0, 8) }, snoozeMinutes: 30 }));
    const ids = [(await pendingFor(a.id))[0].id, (await pendingFor(b.id))[0].id];
    now = at(0, 8, 5);
    const snap = await service.snoozeMany(ids);
    expect(snap.reminders).toHaveLength(2);
    expect((await pendingFor(a.id))[0].fireAt).toBe(now + 10 * MIN);
    expect((await pendingFor(b.id))[0].fireAt).toBe(now + 30 * MIN);
  });

  it('deleteHistoryEntries hides done and missed entries and they stay gone after refresh', async () => {
    const r = await createOk(draft({ schedule: daily9 }));
    const [first] = await pendingFor(r.id);
    await service.markDone(first.id);
    now = at(2, 10); // Dec 4 09:00 missed, Dec 5 09:00 open
    await service.refresh();
    const missed = (await occurrences.listForReminder(r.id)).find((o) => o.status === 'missed')!;
    await service.deleteHistoryEntries([first.id, missed.id]);
    const ids = async () => (await service.loadHistoryItems()).map((h) => h.occurrence.id);
    expect(await ids()).not.toContain(first.id);
    expect(await ids()).not.toContain(missed.id);
    now += HOUR;
    await service.refresh();
    expect(await ids()).not.toContain(first.id);
    expect(await ids()).not.toContain(missed.id);
  });

  it('deleteHistoryEntries on an open missed one-time reminder stops it and leaves no pending row', async () => {
    const r = await createOk(once(9));
    now = at(0, 12);
    const [open] = await pendingFor(r.id);
    await service.deleteHistoryEntries([open.id]);
    expect(await pendingFor(r.id)).toEqual([]);
    expect((await reminders.get(r.id))?.status).toBe('stopped');
    expect((await service.loadHistoryItems()).map((h) => h.occurrence.id)).not.toContain(open.id);
  });

  it('deleteReminders tombstones all, with one re-plan', async () => {
    const a = await createOk(once(9));
    const b = await createOk(draft({ schedule: daily9 }));
    const before = scheduler.plans.length;
    await service.deleteReminders([a.id, b.id]);
    expect(await reminders.get(a.id)).toBeNull();
    expect(await reminders.get(b.id)).toBeNull();
    expect(await occurrences.listPending()).toEqual([]);
    expect(scheduler.plans.length).toBe(before + 1);
  });
});
