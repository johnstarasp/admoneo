import { buildAlertPlan, MAX_PLANNED_ALERTS, PER_REMINDER_LOOKAHEAD } from '../alert-plan';
import type { HomeItem } from '../home';
import { occurrenceId } from '../ids';
import type { Reminder, Schedule } from '../types';

const t = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();

const reminder = (id: string, schedule: Schedule, over: Partial<Reminder> = {}): Reminder => ({
  id,
  title: `T-${id}`,
  note: `N-${id}`,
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
const pendingItem = (r: Reminder, scheduledAt: number, fireAt = scheduledAt): HomeItem => ({
  reminder: r,
  occurrence: {
    id: occurrenceId(r.id, scheduledAt),
    reminderId: r.id,
    scheduledAt,
    fireAt,
    status: 'pending',
    snoozeCount: 0,
    completedAt: null,
    updatedAt: 0,
    deletedAt: null,
    plannedTz: 'Europe/Athens',
  },
});
const daily = (hour: number): Schedule => ({
  type: 'repeat',
  rule: { kind: 'daily', time: { hour, minute: 0 } },
  startsAt: t(2026, 12, 1),
});

describe('buildAlertPlan', () => {
  const now = t(2026, 12, 3, 12);

  it('constants', () => {
    expect(MAX_PLANNED_ALERTS).toBe(48);
    expect(PER_REMINDER_LOOKAHEAD).toBe(8);
  });

  it('10 daily reminders → 48, sorted ascending, unique ids', () => {
    const reminders = Array.from({ length: 10 }, (_, i) => reminder(`r${i}`, daily(13 + i)));
    const items = reminders.map((r, i) => pendingItem(r, t(2026, 12, 3, 13 + i)));
    const plan = buildAlertPlan(items, reminders, now, true);
    expect(plan).toHaveLength(48);
    for (let i = 1; i < plan.length; i++) expect(plan[i].fireAt).toBeGreaterThanOrEqual(plan[i - 1].fireAt);
    expect(new Set(plan.map((p) => p.id)).size).toBe(48);
    expect(plan[0]).toEqual({
      id: occurrenceId('r0', t(2026, 12, 3, 13)),
      reminderId: 'r0',
      occurrenceScheduledAt: t(2026, 12, 3, 13),
      fireAt: t(2026, 12, 3, 13),
      title: 'T-r0',
      body: 'N-r0',
      mode: 'alarm',
      snoozeMinutes: 10,
      snoozeCount: 0,
    });
  });

  it('carries each reminder\'s snooze length (the alarm re-rings natively by it)', () => {
    const a = reminder('a', daily(13), { snoozeMinutes: 5 });
    const b = reminder('b', { type: 'once', dueAt: t(2026, 12, 3, 14) }, { snoozeMinutes: 30 });
    const plan = buildAlertPlan([pendingItem(a, t(2026, 12, 3, 13)), pendingItem(b, t(2026, 12, 3, 14))], [a, b], now, true);
    expect(plan.filter((p) => p.reminderId === 'a').every((p) => p.snoozeMinutes === 5)).toBe(true);
    expect(plan.find((p) => p.reminderId === 'b')?.snoozeMinutes).toBe(30);
  });

  it('one repeating reminder → pending + 7 lookahead, no duplicates', () => {
    const r = reminder('r', daily(13));
    const plan = buildAlertPlan([pendingItem(r, t(2026, 12, 3, 13))], [r], now, true);
    expect(plan.map((p) => p.occurrenceScheduledAt)).toEqual(
      Array.from({ length: 8 }, (_, i) => t(2026, 12, 3 + i, 13)),
    );
  });

  it('snoozed pending uses fireAt; lookahead continues after scheduledAt', () => {
    const r = reminder('r', daily(9));
    const plan = buildAlertPlan([pendingItem(r, t(2026, 12, 3, 9), t(2026, 12, 3, 12, 10))], [r], now, true);
    expect(plan[0]).toMatchObject({ occurrenceScheduledAt: t(2026, 12, 3, 9), fireAt: t(2026, 12, 3, 12, 10) });
    expect(plan[1].fireAt).toBe(t(2026, 12, 4, 9));
    expect(plan).toHaveLength(8);
  });

  it('overdue pending is not planned but lookahead still is', () => {
    const r = reminder('r', daily(9));
    const plan = buildAlertPlan([pendingItem(r, t(2026, 12, 3, 9))], [r], now, true);
    expect(plan.map((p) => p.fireAt)).toEqual(Array.from({ length: 7 }, (_, i) => t(2026, 12, 4 + i, 9)));
  });

  it('alarmSupported=false → every mode notification', () => {
    const a = reminder('a', daily(13), { alertMode: 'alarm' });
    const b = reminder('b', { type: 'once', dueAt: t(2026, 12, 4, 9) }, { alertMode: 'both' });
    const plan = buildAlertPlan([pendingItem(a, t(2026, 12, 3, 13)), pendingItem(b, t(2026, 12, 4, 9))], [a, b], now, false);
    expect(plan.length).toBeGreaterThan(0);
    plan.forEach((p) => expect(p.mode).toBe('notification'));
  });

  it('once reminders get no lookahead', () => {
    const b = reminder('b', { type: 'once', dueAt: t(2026, 12, 4, 9) }, { alertMode: 'both' });
    const plan = buildAlertPlan([pendingItem(b, t(2026, 12, 4, 9))], [b], now, true);
    expect(plan).toHaveLength(1);
    expect(plan[0].mode).toBe('both');
  });

  it('lookahead skips future occurrences already done or skipped', () => {
    const r = reminder('r', daily(13));
    const settled = (scheduledAt: number, status: 'done' | 'skipped'): HomeItem => {
      const item = pendingItem(r, scheduledAt);
      return { ...item, occurrence: { ...item.occurrence, status } };
    };
    const plan = buildAlertPlan(
      [pendingItem(r, t(2026, 12, 3, 13)), settled(t(2026, 12, 5, 13), 'done'), settled(t(2026, 12, 6, 13), 'skipped')],
      [r],
      now,
      true,
    );
    const times = plan.map((p) => p.occurrenceScheduledAt);
    expect(times).not.toContain(t(2026, 12, 5, 13));
    expect(times).not.toContain(t(2026, 12, 6, 13));
    expect(times).toContain(t(2026, 12, 4, 13));
  });

  it('completed/stopped/deleted reminders excluded', () => {
    const c = reminder('c', { type: 'once', dueAt: t(2026, 12, 4, 9) }, { status: 'completed' });
    const s = reminder('s', daily(13), { status: 'stopped' });
    const d = reminder('d', daily(13), { deletedAt: 1 });
    const plan = buildAlertPlan(
      [pendingItem(c, t(2026, 12, 4, 9)), pendingItem(s, t(2026, 12, 3, 13)), pendingItem(d, t(2026, 12, 3, 13))],
      [c, s, d],
      now,
      true,
    );
    expect(plan).toEqual([]);
  });
});
