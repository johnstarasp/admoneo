import { buildAlertPlan } from '../alert-plan';
import { occurrenceId } from '../ids';
import { complete, reconcileReminder, skipOccurrence, snooze } from '../occurrence-rules';
import type { Occurrence, Reminder, Schedule } from '../types';

const t = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const MIN = 60_000;

const reminder = (schedule: Schedule, over: Partial<Reminder> = {}): Reminder => ({
  id: 'r1',
  title: 'Pills',
  note: null,
  alertMode: 'alarm',
  schedule,
  snoozeMinutes: 10,
  status: 'active',
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  ...over,
});
const occ = (reminderId: string, scheduledAt: number, over: Partial<Occurrence> = {}): Occurrence => ({
  id: occurrenceId(reminderId, scheduledAt),
  reminderId,
  scheduledAt,
  fireAt: scheduledAt,
  status: 'pending',
  snoozeCount: 0,
  completedAt: null,
  updatedAt: 0,
  deletedAt: null,
  ...over,
});
const daily9 = (startsAt: number): Schedule => ({
  type: 'repeat',
  rule: { kind: 'daily', time: { hour: 9, minute: 0 } },
  startsAt,
});

/** Apply upserts on top of existing (by id). */
const merge = (existing: Occurrence[], upserts: Occurrence[]): Occurrence[] => {
  const map = new Map(existing.map((o) => [o.id, o]));
  upserts.forEach((o) => map.set(o.id, o));
  return [...map.values()].sort((a, b) => a.scheduledAt - b.scheduledAt);
};

describe('snooze / complete / skip', () => {
  it('snooze twice increments count and fires from now', () => {
    const o = occ('r1', t(2026, 12, 3, 9));
    const now1 = t(2026, 12, 3, 9, 1);
    const once = snooze(o, 10, now1);
    const now2 = t(2026, 12, 3, 9, 12);
    const twice = snooze(once, 10, now2);
    expect(twice.snoozeCount).toBe(2);
    expect(twice.fireAt).toBe(now2 + 10 * MIN);
    expect(twice.updatedAt).toBe(now2);
    expect(twice.scheduledAt).toBe(o.scheduledAt);
    expect(twice.status).toBe('pending');
  });
  it('snooze on a not-yet-fired occurrence pushes it later from its fireAt, never earlier', () => {
    const o = occ('r1', t(2026, 12, 3, 18));
    const res = snooze(o, 10, t(2026, 12, 3, 14));
    expect(res.fireAt).toBe(t(2026, 12, 3, 18, 10));
    expect(res.snoozeCount).toBe(1);
  });
  it('snooze on a fired/overdue occurrence fires from now', () => {
    const o = occ('r1', t(2026, 12, 3, 9));
    const now = t(2026, 12, 3, 11);
    expect(snooze(o, 15, now).fireAt).toBe(now + 15 * MIN);
  });
  it('snooze from an explicit action time (a native alarm snooze drained later) uses that time, not now', () => {
    const o = occ('r1', t(2026, 12, 3, 9));
    const tapped = t(2026, 12, 3, 9, 1);
    const drained = t(2026, 12, 3, 9, 30);
    const res = snooze(o, 10, drained, tapped);
    expect(res.fireAt).toBe(tapped + 10 * MIN);
    expect(res.snoozeCount).toBe(1);
    expect(res.updatedAt).toBe(drained);
    // Never earlier than an occurrence's own (later) fireAt.
    expect(snooze(occ('r1', t(2026, 12, 3, 18)), 10, drained, tapped).fireAt).toBe(t(2026, 12, 3, 18, 10));
  });
  it('complete sets done and completedAt', () => {
    const now = t(2026, 12, 3, 9, 5);
    const r = complete(occ('r1', t(2026, 12, 3, 9)), now);
    expect(r).toMatchObject({ status: 'done', completedAt: now, updatedAt: now });
  });
  it('skipOccurrence sets skipped', () => {
    const now = t(2026, 12, 3, 9, 5);
    expect(skipOccurrence(occ('r1', t(2026, 12, 3, 9)), now)).toMatchObject({ status: 'skipped', updatedAt: now });
  });
});

describe('reconcileReminder — repeat', () => {
  const day0 = t(2026, 12, 3, 9);
  const r = reminder(daily9(day0));

  it('7-day absence: 7 missed, one overdue pending; idempotent', () => {
    const existing = [occ('r1', day0)];
    const now = t(2026, 12, 10, 10);
    const res = reconcileReminder(r, existing, now);
    const all = merge(existing, res.upserts);
    const missed = all.filter((o) => o.status === 'missed');
    const pending = all.filter((o) => o.status === 'pending');
    expect(missed.map((o) => o.scheduledAt)).toEqual([0, 1, 2, 3, 4, 5, 6].map((d) => t(2026, 12, 3 + d, 9)));
    expect(pending).toHaveLength(1);
    expect(pending[0].scheduledAt).toBe(t(2026, 12, 10, 9));
    expect(pending[0]).toMatchObject({
      id: occurrenceId('r1', t(2026, 12, 10, 9)),
      fireAt: t(2026, 12, 10, 9),
      snoozeCount: 0,
      completedAt: null,
      updatedAt: now,
      deletedAt: null,
    });
    expect(res.reminder).toBe(r);

    const again = reconcileReminder(res.reminder, all, now);
    expect(again.upserts).toEqual([]);
    expect(again.reminder).toBe(r);
  });

  it('60-day absence: at most 30 missed rows', () => {
    const existing = [occ('r1', day0)];
    const now = t(2027, 2, 1, 10);
    const res = reconcileReminder(r, existing, now);
    const all = merge(existing, res.upserts);
    const missed = all.filter((o) => o.status === 'missed');
    expect(missed).toHaveLength(30);
    // existing day-0 row closed + the 29 most recent backfilled periods (Jan 3 … Jan 31)
    expect(missed[0].scheduledAt).toBe(day0);
    expect(missed[1].scheduledAt).toBe(t(2027, 1, 3, 9));
    expect(missed[29].scheduledAt).toBe(t(2027, 1, 31, 9));
    expect(res.upserts.filter((o) => o.scheduledAt > day0 && o.scheduledAt < t(2027, 1, 3, 9))).toEqual([]);
    const pending = all.filter((o) => o.status === 'pending');
    expect(pending).toHaveLength(1);
    expect(pending[0].scheduledAt).toBe(t(2027, 2, 1, 9));
    expect(reconcileReminder(r, all, now).upserts).toEqual([]);
  });

  it('snoozed pending is closed as missed by scheduledAt when next occurrence is due', () => {
    const existing = [occ('r1', day0, { fireAt: t(2026, 12, 4, 9, 30), snoozeCount: 3 })];
    const now = t(2026, 12, 4, 9, 5);
    const all = merge(existing, reconcileReminder(r, existing, now).upserts);
    expect(all.map((o) => o.status)).toEqual(['missed', 'pending']);
  });

  it('creates first occurrence when none exist', () => {
    const now = t(2026, 12, 2, 12);
    const res = reconcileReminder(r, [], now);
    expect(res.upserts.map((o) => o.scheduledAt)).toEqual([day0]);
    expect(res.upserts[0].status).toBe('pending');
  });

  it('overdue pending stays pending until next is due', () => {
    const existing = [occ('r1', day0)];
    expect(reconcileReminder(r, existing, t(2026, 12, 3, 23)).upserts).toEqual([]);
  });

  it('after Done today, creates the next occurrence > now', () => {
    const now = t(2026, 12, 3, 9, 5);
    const existing = [occ('r1', day0, { status: 'done', completedAt: now })];
    const res = reconcileReminder(r, existing, now);
    expect(res.upserts).toHaveLength(1);
    expect(res.upserts[0]).toMatchObject({ scheduledAt: t(2026, 12, 4, 9), status: 'pending' });
    expect(reconcileReminder(r, merge(existing, res.upserts), now).upserts).toEqual([]);
  });

  it('done ahead on day+2, then done today → day+1 pending (in-between kept)', () => {
    const now = t(2026, 12, 3, 8);
    const existing = [
      occ('r1', day0, { status: 'done', completedAt: now }),
      occ('r1', t(2026, 12, 5, 9), { status: 'done', completedAt: now }),
    ];
    const res = reconcileReminder(r, existing, now);
    expect(res.upserts).toEqual([occ('r1', t(2026, 12, 4, 9), { updatedAt: now })]);
    expect(reconcileReminder(r, merge(existing, res.upserts), now).upserts).toEqual([]);
  });

  it('settled-ahead rows are skipped when choosing the next pending', () => {
    const now = t(2026, 12, 3, 9, 5);
    const existing = [
      occ('r1', day0, { status: 'done', completedAt: now }),
      occ('r1', t(2026, 12, 4, 9), { status: 'skipped' }),
      occ('r1', t(2026, 12, 5, 9), { status: 'done', completedAt: now }),
    ];
    const res = reconcileReminder(r, existing, now);
    expect(res.upserts.map((o) => o.scheduledAt)).toEqual([t(2026, 12, 6, 9)]);
  });

  it('done ahead on day+2 does not hide day+1 when time passes', () => {
    const existing = [occ('r1', day0), occ('r1', t(2026, 12, 5, 9), { status: 'done', completedAt: day0 - MIN })];
    const now = t(2026, 12, 4, 10);
    const res = reconcileReminder(r, existing, now);
    expect(res.upserts.map((o) => [o.scheduledAt, o.status])).toEqual([
      [day0, 'missed'],
      [t(2026, 12, 4, 9), 'pending'],
    ]);
    const all = merge(existing, res.upserts);
    expect(reconcileReminder(r, all, now).upserts).toEqual([]);
    // Once day+2 has passed, day+1 closes as missed and the next is day+3.
    const later = t(2026, 12, 5, 10);
    expect(reconcileReminder(r, all, later).upserts.map((o) => [o.scheduledAt, o.status])).toEqual([
      [t(2026, 12, 4, 9), 'missed'],
      [t(2026, 12, 6, 9), 'pending'],
    ]);
  });

  it('ignores other reminders occurrences', () => {
    const existing = [occ('r2', t(2027, 1, 1, 9))];
    const res = reconcileReminder(r, existing, t(2026, 12, 2, 12));
    expect(res.upserts.map((o) => o.id)).toEqual([occurrenceId('r1', day0)]);
  });

  it('schedule edit: soft-deleted future rows do not advance the cursor', () => {
    // daily 09:00 edited to 18:00 at Dec 3 12:00; today's 09:00 done; tomorrow's 09:00 tombstoned by the edit
    const now = t(2026, 12, 3, 12);
    const edited = reminder({ type: 'repeat', rule: { kind: 'daily', time: { hour: 18, minute: 0 } }, startsAt: day0 });
    const existing = [
      occ('r1', day0, { status: 'done', completedAt: t(2026, 12, 3, 9, 5) }),
      occ('r1', t(2026, 12, 4, 9), { deletedAt: now }),
    ];
    const res = reconcileReminder(edited, existing, now);
    expect(res.upserts).toHaveLength(1);
    expect(res.upserts[0]).toMatchObject({ scheduledAt: t(2026, 12, 3, 18), status: 'pending', deletedAt: null });
    expect(reconcileReminder(edited, merge(existing, res.upserts), now).upserts).toEqual([]);
  });

  it('editing back resurrects the tombstoned row at the target time', () => {
    // 09:00 → 18:00 → back to 09:00, all at Dec 3 12:00 (today's 09:00 done)
    const now = t(2026, 12, 3, 12);
    const tomb = occ('r1', t(2026, 12, 4, 9), { snoozeCount: 2, fireAt: 1, deletedAt: now - 1, updatedAt: now - 1 });
    const existing = [
      occ('r1', day0, { status: 'done', completedAt: t(2026, 12, 3, 9, 5) }),
      tomb,
      occ('r1', t(2026, 12, 3, 18), { deletedAt: now }),
    ];
    const res = reconcileReminder(r, existing, now);
    expect(res.upserts).toEqual([occ('r1', t(2026, 12, 4, 9), { updatedAt: now })]);
    const all = merge(existing, res.upserts);
    expect(all.filter((o) => o.deletedAt === null && o.status === 'pending')).toHaveLength(1);
    expect(new Set(all.map((o) => o.id)).size).toBe(all.length);
    expect(reconcileReminder(r, all, now).upserts).toEqual([]);
  });

  it('time-zone change: an off-schedule future pending row is replaced by the on-schedule slot', () => {
    // Created as Dec 4 09:00 in the old zone; after moving one hour west it reads 10:00 locally.
    const now = t(2026, 12, 3, 12);
    const stale = occ('r1', t(2026, 12, 4, 10));
    const existing = [occ('r1', day0, { status: 'done', completedAt: t(2026, 12, 3, 9, 5) }), stale];
    const res = reconcileReminder(r, existing, now);
    expect(res.upserts.find((o) => o.id === stale.id)).toMatchObject({ deletedAt: now, updatedAt: now });
    const all = merge(existing, res.upserts);
    const live = all.filter((o) => o.deletedAt === null);
    expect(live.filter((o) => o.status === 'pending').map((o) => o.scheduledAt)).toEqual([t(2026, 12, 4, 9)]);
    expect(reconcileReminder(r, all, now).upserts).toEqual([]);

    const plan = buildAlertPlan(live.map((occurrence) => ({ reminder: r, occurrence })), [r], now, false);
    const dec4 = plan.filter((a) => new Date(a.fireAt).getDate() === 4);
    expect(dec4.map((a) => a.fireAt)).toEqual([t(2026, 12, 4, 9)]);
  });

  it('time-zone change: a snoozed off-schedule row is left alone', () => {
    const now = t(2026, 12, 3, 12);
    const snoozed = occ('r1', t(2026, 12, 4, 10), { snoozeCount: 1, fireAt: t(2026, 12, 4, 10, 10) });
    const existing = [occ('r1', day0, { status: 'done', completedAt: t(2026, 12, 3, 9, 5) }), snoozed];
    expect(reconcileReminder(r, existing, now).upserts).toEqual([]);
  });

  it('an off-schedule pending row that is already due is left alone', () => {
    const now = t(2026, 12, 3, 12);
    const overdue = occ('r1', t(2026, 12, 3, 10));
    expect(reconcileReminder(r, [overdue], now).upserts.some((o) => o.id === overdue.id)).toBe(false);
  });

  it('stopped reminder → no upserts', () => {
    const stopped = reminder(daily9(day0), { status: 'stopped' });
    const res = reconcileReminder(stopped, [occ('r1', day0)], t(2026, 12, 10, 10));
    expect(res.upserts).toEqual([]);
    expect(res.reminder).toBe(stopped);
  });

  it('deleted reminder → no upserts', () => {
    const del = reminder(daily9(day0), { deletedAt: 1 });
    expect(reconcileReminder(del, [], t(2026, 12, 10, 10)).upserts).toEqual([]);
  });
});

describe('reconcileReminder — once', () => {
  const due = t(2026, 12, 5, 9);
  const r = reminder({ type: 'once', dueAt: due });

  it('creates the occurrence at dueAt', () => {
    const now = t(2026, 12, 3, 9);
    const res = reconcileReminder(r, [], now);
    expect(res.upserts).toEqual([occ('r1', due, { updatedAt: now })]);
    expect(reconcileReminder(r, res.upserts, now).upserts).toEqual([]);
  });

  it('resurrects a tombstoned occurrence at dueAt (edited back)', () => {
    const now = t(2026, 12, 3, 9);
    const res = reconcileReminder(r, [occ('r1', due, { deletedAt: now - 1, snoozeCount: 1 })], now);
    expect(res.upserts).toEqual([occ('r1', due, { updatedAt: now })]);
  });

  it('stays overdue (pending) long after dueAt', () => {
    const existing = [occ('r1', due)];
    expect(reconcileReminder(r, existing, t(2027, 3, 1)).upserts).toEqual([]);
  });

  it('done → reminder completed', () => {
    const now = t(2026, 12, 5, 9, 1);
    const res = reconcileReminder(r, [occ('r1', due, { status: 'done', completedAt: now })], now);
    expect(res.upserts).toEqual([]);
    expect(res.reminder).toMatchObject({ status: 'completed', updatedAt: now });
  });

  it('stopped → no upserts', () => {
    const stopped = { ...r, status: 'stopped' as const };
    expect(reconcileReminder(stopped, [], t(2026, 12, 3)).upserts).toEqual([]);
  });
});
