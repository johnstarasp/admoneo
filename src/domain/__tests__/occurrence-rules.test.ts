import { inTimeZone } from '@test/support/time-zone';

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
  noteId: null,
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
  plannedTz: 'Europe/Athens',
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
      plannedTz: 'Europe/Athens',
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
    // The service starts an edited series no earlier than the edit (rows before it are history).
    const edited = reminder({ type: 'repeat', rule: { kind: 'daily', time: { hour: 18, minute: 0 } }, startsAt: now });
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

  it('tombstones leftover pending rows of an old series (stop repeating seen late), keeping its own snoozed row', () => {
    const now = t(2026, 12, 5, 9, 5); // snoozed to 09:10, still ahead
    const own = occ('r1', due, { fireAt: due + 10 * MIN, snoozeCount: 1 });
    const leftover = occ('r1', t(2026, 12, 6, 9));
    const history = occ('r1', t(2026, 12, 4, 9), { status: 'missed' });
    const res = reconcileReminder(r, [history, own, leftover], now);
    expect(res.upserts).toEqual([{ ...leftover, deletedAt: now, updatedAt: now }]);
    expect(res.reminder).toBe(r);
    const after = merge([history, own, leftover], res.upserts);
    expect(reconcileReminder(r, after, now).upserts).toEqual([]);
    // The leftover never rings: only the kept row is planned.
    const items = after.map((o) => ({ reminder: r, occurrence: o }));
    expect(buildAlertPlan(items, [r], now, true).map((a) => a.id)).toEqual([own.id]);
  });

  it('a leftover pending row is tombstoned even when its own row is already settled', () => {
    const now = t(2026, 12, 5, 9, 30);
    const own = occ('r1', due, { status: 'missed' });
    const leftover = occ('r1', t(2026, 12, 6, 9));
    const res = reconcileReminder(r, [own, leftover], now);
    expect(res.upserts).toEqual([{ ...leftover, deletedAt: now, updatedAt: now }]);
  });

  it('stopped → no upserts', () => {
    const stopped = { ...r, status: 'stopped' as const };
    expect(reconcileReminder(stopped, [], t(2026, 12, 3)).upserts).toEqual([]);
  });
});

describe('reconcileReminder — time-zone change (repeats follow local wall-clock time)', () => {
  // Instants in UTC; in December Athens is UTC+2 and London UTC+0.
  const Z = (d: number, h: number, min = 0) => Date.UTC(2026, 11, d, h, min);
  const daily10: Schedule = {
    type: 'repeat',
    rule: { kind: 'daily', time: { hour: 10, minute: 0 } },
    startsAt: Z(1, 6), // Dec 1, 08:00 Athens / 06:00 London
  };
  const r = reminder(daily10);
  const live = (all: Occurrence[]) => all.filter((o) => o.deletedAt === null);
  const byStatus = (all: Occurrence[], s: Occurrence['status']) =>
    live(all)
      .filter((o) => o.status === s)
      .map((o) => o.scheduledAt);

  /** Reconciles in `tz`, checks idempotence and returns every row after the upserts. */
  const reconcileIn = (tz: string, existing: Occurrence[], now: number) =>
    inTimeZone(tz, () => {
      const all = merge(existing, reconcileReminder(r, existing, now).upserts);
      expect(reconcileReminder(r, all, now).upserts).toEqual([]);
      return all;
    });

  describe('Athens → London (west)', () => {
    // Planned in Athens: 10:00 Athens = 08:00 UTC.
    const planned = () => [occ('r1', Z(2, 8), { status: 'done', completedAt: Z(2, 8, 5) }), occ('r1', Z(3, 8))];

    it("before the slot: today's row moves to 10:00 London; nothing is backfilled", () => {
      const all = reconcileIn('Europe/London', planned(), Z(3, 7)); // 07:00 London
      expect(byStatus(all, 'pending')).toEqual([Z(3, 10)]);
      expect(byStatus(all, 'missed')).toEqual([]);
      expect(all.find((o) => o.scheduledAt === Z(3, 8))?.deletedAt).toBe(Z(3, 7));
      expect(all.find((o) => o.scheduledAt === Z(3, 10))?.plannedTz).toBe('Europe/London');
      inTimeZone('Europe/London', () => {
        const items = live(all).map((occurrence) => ({ reminder: r, occurrence }));
        const plan = buildAlertPlan(items, [r], Z(3, 7), false);
        expect(plan.slice(0, 2).map((a) => a.fireAt)).toEqual([Z(3, 10), Z(4, 10)]);
      });
    });

    it('between the old and the new instant: the row that rang early moves to 10:00 London', () => {
      const all = reconcileIn('Europe/London', planned(), Z(3, 9)); // 09:00 London
      expect(byStatus(all, 'pending')).toEqual([Z(3, 10)]);
      expect(byStatus(all, 'missed')).toEqual([]);
    });

    it("after the slot: the overdue row is today's slot — no second row, nothing missed", () => {
      const all = reconcileIn('Europe/London', planned(), Z(3, 10, 30));
      expect(byStatus(all, 'pending')).toEqual([Z(3, 8)]);
      expect(byStatus(all, 'missed')).toEqual([]);
      expect(live(all)).toHaveLength(2);

      // Tomorrow's slot closes it as missed for real, and tomorrow follows London time.
      const next = reconcileIn('Europe/London', all, Z(4, 10, 30));
      expect(byStatus(next, 'missed')).toEqual([Z(3, 8)]);
      expect(byStatus(next, 'pending')).toEqual([Z(4, 10)]);
    });

    it("a snoozed row stays and still stands for today's slot", () => {
      const existing = [
        occ('r1', Z(2, 8), { status: 'done', completedAt: Z(2, 8, 5) }),
        occ('r1', Z(3, 8), { snoozeCount: 1, fireAt: Z(3, 8, 10) }),
      ];
      const all = reconcileIn('Europe/London', existing, Z(3, 10, 30));
      expect(byStatus(all, 'pending')).toEqual([Z(3, 8)]);
      expect(byStatus(all, 'missed')).toEqual([]);
    });

    it("alerts: a snoozed row's slot is not planned a second time", () => {
      const existing = [occ('r1', Z(3, 8), { snoozeCount: 1, fireAt: Z(3, 9, 30) })];
      const all = reconcileIn('Europe/London', existing, Z(3, 9));
      inTimeZone('Europe/London', () => {
        const items = live(all).map((occurrence) => ({ reminder: r, occurrence }));
        const plan = buildAlertPlan(items, [r], Z(3, 9), false);
        expect(plan.slice(0, 2).map((a) => a.fireAt)).toEqual([Z(3, 9, 30), Z(4, 10)]);
      });
    });

    it("done in Athens today: today's London slot is not re-created", () => {
      const existing = [occ('r1', Z(3, 8), { status: 'done', completedAt: Z(3, 8, 5) })];
      const all = reconcileIn('Europe/London', existing, Z(3, 9));
      expect(byStatus(all, 'pending')).toEqual([Z(4, 10)]);
    });
  });

  describe('London → Athens (east)', () => {
    // Planned in London: 10:00 London = 10:00 UTC = 12:00 Athens.
    const london = { plannedTz: 'Europe/London' };
    const planned = () => [
      occ('r1', Z(2, 10), { status: 'done', completedAt: Z(2, 10, 5), ...london }),
      occ('r1', Z(3, 10), london),
    ];

    it("before the slot: today's row moves to 10:00 Athens", () => {
      const all = reconcileIn('Europe/Athens', planned(), Z(3, 7)); // 09:00 Athens
      expect(byStatus(all, 'pending')).toEqual([Z(3, 8)]);
      expect(byStatus(all, 'missed')).toEqual([]);
    });

    it('after 10:00 Athens but before the old instant: one overdue row for today, nothing missed', () => {
      const all = reconcileIn('Europe/Athens', planned(), Z(3, 9)); // 11:00 Athens
      expect(byStatus(all, 'pending')).toEqual([Z(3, 8)]);
      expect(byStatus(all, 'missed')).toEqual([]);
    });

    it("after both: the overdue row is today's slot", () => {
      const all = reconcileIn('Europe/Athens', planned(), Z(3, 11)); // 13:00 Athens
      expect(byStatus(all, 'pending')).toEqual([Z(3, 10)]);
      expect(byStatus(all, 'missed')).toEqual([]);
      const next = reconcileIn('Europe/Athens', all, Z(4, 9));
      expect(byStatus(next, 'missed')).toEqual([Z(3, 10)]);
      expect(byStatus(next, 'pending')).toEqual([Z(4, 8)]);
    });
  });

  it('far west (Tokyo → Los Angeles): a row keeps its calendar day', () => {
    // Dec 4 10:00 Tokyo = Dec 4 01:00 UTC = Dec 3 17:00 LA; LA's Dec 4 10:00 is 18:00 UTC.
    const tokyo = { plannedTz: 'Asia/Tokyo' };
    const existing = [occ('r1', Z(3, 1), { status: 'done', completedAt: Z(3, 1), ...tokyo }), occ('r1', Z(4, 1), tokyo)];
    const all = reconcileIn('America/Los_Angeles', existing, Z(3, 20)); // Dec 3 12:00 LA
    expect(byStatus(all, 'pending')).toEqual([Z(4, 18)]);
    expect(byStatus(all, 'missed')).toEqual([]);
  });

  it('across midnight (00:30 daily, Athens → London): no phantom for the previous day', () => {
    const s: Schedule = { type: 'repeat', rule: { kind: 'daily', time: { hour: 0, minute: 30 } }, startsAt: Z(1, 0) };
    const mid = reminder(s);
    // Athens Dec 3 00:30 = Dec 2 22:30 UTC; Athens Dec 4 00:30 = Dec 3 22:30 UTC.
    const existing = [occ('r1', Z(2, 22, 30), { status: 'done', completedAt: Z(2, 22, 35) }), occ('r1', Z(3, 22, 30))];
    inTimeZone('Europe/London', () => {
      const now = Z(3, 22); // Dec 3 22:00 London
      const all = merge(existing, reconcileReminder(mid, existing, now).upserts);
      expect(reconcileReminder(mid, all, now).upserts).toEqual([]);
      expect(byStatus(all, 'pending')).toEqual([Z(4, 0, 30)]);
      expect(byStatus(all, 'missed')).toEqual([]);
    });
  });

  it('half-hour zone (Kolkata → Athens): the row moves to 10:00 Athens', () => {
    // 10:00 Kolkata (UTC+5:30) = 04:30 UTC; 10:00 Athens = 08:00 UTC.
    const kolkata = { plannedTz: 'Asia/Kolkata' };
    const existing = [
      occ('r1', Z(2, 4, 30), { status: 'done', completedAt: Z(2, 4, 35), ...kolkata }),
      occ('r1', Z(3, 4, 30), kolkata),
    ];
    const all = reconcileIn('Europe/Athens', existing, Z(3, 6)); // 08:00 Athens
    expect(byStatus(all, 'pending')).toEqual([Z(3, 8)]);
    expect(byStatus(all, 'missed')).toEqual([]);
  });

  it('rows with no recorded zone are treated as planned here (never remapped)', () => {
    // Rows written before zones were recorded keep the old behaviour; only their slot is their own time.
    const existing = [occ('r1', Z(3, 8), { snoozeCount: 1, fireAt: Z(3, 8, 10), plannedTz: null })];
    inTimeZone('Europe/London', () => {
      const res = reconcileReminder(r, existing, Z(3, 10, 30));
      expect(res.upserts.map((o) => [o.scheduledAt, o.status])).toEqual([
        [Z(3, 8), 'missed'],
        [Z(3, 10), 'pending'],
      ]);
    });
  });

  it('a DST change in the same zone creates nothing extra', () => {
    const s: Schedule = { type: 'repeat', rule: { kind: 'daily', time: { hour: 10, minute: 0 } }, startsAt: t(2027, 3, 20) };
    const dst = reminder(s);
    // Mar 28 2027: Athens springs forward; both rows were planned before the change.
    const existing = [occ('r1', t(2027, 3, 27, 10), { status: 'done', completedAt: 1 }), occ('r1', t(2027, 3, 28, 10))];
    expect(reconcileReminder(dst, existing, t(2027, 3, 28, 9)).upserts).toEqual([]);
    const after = reconcileReminder(dst, existing, t(2027, 3, 29, 10, 30));
    expect(after.upserts.map((o) => [o.scheduledAt, o.status])).toEqual([
      [t(2027, 3, 28, 10), 'missed'],
      [t(2027, 3, 29, 10), 'pending'],
    ]);
  });

  it('one-time reminders keep their absolute instant', () => {
    const once = reminder({ type: 'once', dueAt: Z(5, 8) }); // planned as 10:00 Athens
    const existing = [occ('r1', Z(5, 8))];
    inTimeZone('Europe/London', () => {
      expect(reconcileReminder(once, existing, Z(3, 12)).upserts).toEqual([]);
      expect(reconcileReminder(once, existing, Z(5, 9)).upserts).toEqual([]);
    });
  });
});

describe('reconcileReminder — settled tombstones (History delete)', () => {
  it('a tombstoned missed slot of a repeat is not re-created', () => {
    const r = reminder(daily9(t(2026, 12, 15)));
    const now = t(2026, 12, 17, 8);
    const gone = occ('r1', t(2026, 12, 16, 9), { status: 'missed', deletedAt: 5 });
    const existing = [
      occ('r1', t(2026, 12, 15, 9), { status: 'done' }),
      gone,
      occ('r1', t(2026, 12, 17, 9)),
    ];
    const res = reconcileReminder(r, existing, now);
    expect(res.upserts.map((o) => o.id)).not.toContain(gone.id);
  });
  it('a tombstoned latest past slot still advances the cursor', () => {
    const r = reminder(daily9(t(2026, 12, 15)));
    const now = t(2026, 12, 16, 10);
    const existing = [
      occ('r1', t(2026, 12, 15, 9), { status: 'done' }),
      occ('r1', t(2026, 12, 16, 9), { status: 'skipped', deletedAt: 5 }),
    ];
    const res = reconcileReminder(r, existing, now);
    expect(res.upserts).toHaveLength(1);
    expect(res.upserts[0]).toMatchObject({ scheduledAt: t(2026, 12, 17, 9), status: 'pending', deletedAt: null });
  });
  it('a once reminder whose only row is a settled tombstone gets no new row and stops', () => {
    const due = t(2026, 12, 3, 9);
    const r = reminder({ type: 'once', dueAt: due });
    const now = t(2026, 12, 3, 12);
    const skipped = reconcileReminder(r, [occ('r1', due, { status: 'skipped', deletedAt: 5 })], now);
    expect(skipped.upserts).toEqual([]);
    expect(skipped.reminder.status).toBe('stopped');
    const done = reconcileReminder(r, [occ('r1', due, { status: 'done', deletedAt: 5 })], now);
    expect(done.upserts).toEqual([]);
    expect(done.reminder.status).toBe('completed');
  });
  it('pending tombstones are still ignored (schedule edits re-plan)', () => {
    const r = reminder(daily9(t(2026, 12, 15)));
    const now = t(2026, 12, 16, 10);
    const tomb = occ('r1', t(2026, 12, 17, 9), { deletedAt: 5 });
    const existing = [occ('r1', t(2026, 12, 16, 9), { status: 'done' }), tomb];
    const res = reconcileReminder(r, existing, now);
    expect(res.upserts).toEqual([expect.objectContaining({ id: tomb.id, status: 'pending', deletedAt: null })]);
  });
});
