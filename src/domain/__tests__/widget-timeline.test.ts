import { occurrenceId } from '../ids';
import type { HomeItem } from '../home';
import type { Occurrence, Reminder, Schedule } from '../types';
import { buildWidgetTimeline, planWidgetTimeline, projectItems, widgetStateAt } from '../widget-timeline';
import { WIDGET_HORIZON_MS, WIDGET_MAX_ENTRIES } from '../widget-constants';

// Tests run in Europe/Athens (jest.config.js).
const t = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();

const item = (
  id: string,
  scheduledAt: number,
  o: Partial<Occurrence> = {},
  r: Partial<Reminder> = {},
): HomeItem => ({
  reminder: {
    id,
    title: `Title ${id}`,
    note: null,
    alertMode: 'notification',
    schedule: { type: 'once', dueAt: scheduledAt },
    snoozeMinutes: 10,
    status: 'active',
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    noteId: null,
    ...r,
  },
  occurrence: {
    id: occurrenceId(id, scheduledAt),
    reminderId: id,
    scheduledAt,
    fireAt: scheduledAt,
    status: 'pending',
    snoozeCount: 0,
    completedAt: null,
    updatedAt: 0,
    deletedAt: null,
    plannedTz: 'Europe/Athens',
    ...o,
  },
});

const daily = (hour: number, minute: number, startsAt: number): Schedule => ({
  type: 'repeat',
  rule: { kind: 'daily', time: { hour, minute } },
  startsAt,
});

const times = (entries: { at: number }[]) => entries.map((e) => new Date(e.at).toString().slice(4, 21));

describe('widgetStateAt', () => {
  const now = t(2026, 12, 10, 12);

  it('is empty on an empty day', () => {
    expect(widgetStateAt([], now)).toEqual({ next: null, upcomingToday: [], moreToday: 0, openToday: 0, openIds: [], later: null });
  });

  it('lists today’s upcoming reminders soonest first, three shown plus three spares, and counts the rest', () => {
    const items = [15, 13, 18, 20, 14, 16, 17, 19].map((h) => item(`r${h}`, t(2026, 12, 10, h)));
    const state = widgetStateAt(items, now);
    expect(state.next?.reminderId).toBe('r13');
    expect(state.upcomingToday.map((r) => r.reminderId)).toEqual(['r13', 'r14', 'r15', 'r16', 'r17', 'r18']);
    expect(state.moreToday).toBe(2);
    expect(state.openToday).toBe(8);
  });

  it('names the occurrences it counts (what Done on the widget takes off) and the first one after today', () => {
    const late = item('late', t(2026, 12, 10, 9));
    const soon = item('soon', t(2026, 12, 10, 13));
    const tmr = item('tmr', t(2026, 12, 11, 9));
    const state = widgetStateAt([late, soon, tmr], now);
    expect(state.openIds.sort()).toEqual([late.occurrence.id, soon.occurrence.id].sort());
    expect(state.openIds).toHaveLength(state.openToday);
    expect(state.upcomingToday[0].occurrenceId).toBe(soon.occurrence.id);
    expect(state.later?.reminderId).toBe('tmr');
    expect(widgetStateAt([tmr], now).later?.reminderId).toBe('tmr');
  });

  it('counts an overdue reminder as left today but never lists it as upcoming', () => {
    const state = widgetStateAt([item('late', t(2026, 12, 10, 9)), item('soon', t(2026, 12, 10, 13))], now);
    expect(state.upcomingToday.map((r) => r.reminderId)).toEqual(['soon']);
    expect(state.openToday).toBe(2);
  });

  it('keeps tomorrow’s reminder as next but not as today’s', () => {
    const state = widgetStateAt([item('tmr', t(2026, 12, 11, 9))], now);
    expect(state.next?.reminderId).toBe('tmr');
    expect(state.upcomingToday).toEqual([]);
    expect(state.openToday).toBe(0);
  });

  it('never counts done reminders', () => {
    const done = item('done', t(2026, 12, 10, 10), { status: 'done', completedAt: t(2026, 12, 10, 10) });
    expect(widgetStateAt([done], now).openToday).toBe(0);
  });

  it('marks repeats, and reminders that ring an alarm', () => {
    const r = item('d', t(2026, 12, 10, 18), {}, { schedule: daily(18, 0, t(2026, 12, 1)) });
    expect(widgetStateAt([r], now).next).toEqual({
      reminderId: 'd',
      occurrenceId: r.occurrence.id,
      title: 'Title d',
      fireAt: t(2026, 12, 10, 18),
      repeat: true,
      alarm: r.reminder.alertMode !== 'notification',
    });
  });
});

describe('buildWidgetTimeline', () => {
  const now = t(2026, 12, 10, 12);

  it('has one entry for an empty day, with nothing after it', () => {
    const entries = buildWidgetTimeline([], now);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toEqual({ at: now, state: { next: null, upcomingToday: [], moreToday: 0, openToday: 0, openIds: [], later: null } });
  });

  it('moves to the next reminder at each one’s time', () => {
    const items = [item('a', t(2026, 12, 10, 13)), item('b', t(2026, 12, 10, 15)), item('c', t(2026, 12, 11, 9))];
    const entries = buildWidgetTimeline(items, now);
    expect(times(entries)).toEqual([
      'Dec 10 2026 12:00',
      'Dec 10 2026 13:00',
      'Dec 10 2026 15:00',
      'Dec 11 2026 00:00',
      'Dec 11 2026 09:00',
    ]);
    expect(entries.map((e) => e.state.next?.reminderId ?? null)).toEqual(['a', 'b', 'c', 'c', null]);
    expect(entries.map((e) => e.state.upcomingToday.length)).toEqual([2, 1, 0, 1, 0]);
    // Past-due reminders stay "left today" after midnight, exactly as Home counts them.
    expect(entries.map((e) => e.state.openToday)).toEqual([2, 2, 2, 3, 3]);
  });

  it('adds a midnight entry when the day’s list changes then', () => {
    const entries = buildWidgetTimeline([item('tmr', t(2026, 12, 11, 9))], now);
    expect(times(entries)).toEqual(['Dec 10 2026 12:00', 'Dec 11 2026 00:00', 'Dec 11 2026 09:00']);
    expect(entries[1].state.upcomingToday.map((r) => r.reminderId)).toEqual(['tmr']);
    expect(entries[1].state.openToday).toBe(1);
  });

  it('treats a reminder already past due as overdue from the first entry', () => {
    const entries = buildWidgetTimeline([item('late', t(2026, 12, 10, 11, 30))], now);
    expect(entries[0].state).toMatchObject({ next: null, upcomingToday: [], moreToday: 0, openToday: 1 });
  });

  it('shows a repeat’s next slot once today’s is done', () => {
    const schedule = daily(18, 0, t(2026, 12, 1, 18));
    const doneToday = item('d', t(2026, 12, 10, 9), { status: 'done', completedAt: t(2026, 12, 10, 9) }, { schedule });
    const tomorrow = item('d', t(2026, 12, 11, 18), {}, { schedule });
    const entries = buildWidgetTimeline([doneToday, tomorrow], now);
    expect(entries[0].state.next?.fireAt).toBe(t(2026, 12, 11, 18));
    expect(entries[0].state.next?.repeat).toBe(true);
    expect(entries[0].state.openToday).toBe(0);
  });

  it('projects a missed repeat the way the app’s reconcile does', () => {
    const r = item('d', t(2026, 12, 10, 18), {}, { schedule: daily(18, 0, t(2026, 12, 1, 18)) });
    // Before tomorrow's slot the overdue row stays pending (Home shows it overdue)...
    expect(projectItems([r], t(2026, 12, 11, 17)).map((i) => i.occurrence.status)).toEqual(['pending']);
    // ...at tomorrow's slot it is missed and the new slot is the pending one.
    const at = projectItems([r], t(2026, 12, 11, 18));
    expect(at.map((i) => [i.occurrence.fireAt, i.occurrence.status])).toEqual(
      expect.arrayContaining([
        [t(2026, 12, 10, 18), 'missed'],
        [t(2026, 12, 11, 18), 'pending'],
      ]),
    );
  });

  it('follows wall-clock time across the spring DST change in Athens', () => {
    // 28 Mar 2027: 03:00 jumps to 04:00 (a 23-hour day).
    const start = t(2027, 3, 27, 22);
    const items = [item('a', t(2027, 3, 28, 9)), item('b', t(2027, 3, 29, 9))];
    const entries = buildWidgetTimeline(items, start);
    expect(times(entries)).toEqual(['Mar 27 2027 22:00', 'Mar 28 2027 00:00', 'Mar 28 2027 09:00', 'Mar 29 2027 00:00', 'Mar 29 2027 09:00']);
    expect(entries[1].state.upcomingToday.map((r) => r.reminderId)).toEqual(['a']);
    expect(entries[3].state.upcomingToday.map((r) => r.reminderId)).toEqual(['b']);
  });

  it('follows wall-clock time across the autumn DST change in Athens', () => {
    // 31 Oct 2027: 04:00 goes back to 03:00 (a 25-hour day). Midnight of 1 Nov is still local midnight.
    const start = t(2027, 10, 31, 1);
    const entries = buildWidgetTimeline([item('x', t(2027, 11, 1, 10))], start);
    expect(times(entries)).toEqual(['Oct 31 2027 01:00', 'Nov 01 2027 00:00', 'Nov 01 2027 10:00']);
    expect(entries[1].at - entries[0].at).toBe(24 * 60 * 60_000); // 01:00 → midnight spans the extra hour
  });

  it('shows a snoozed reminder at its new time', () => {
    const snoozed = item('s', t(2026, 12, 10, 11), { fireAt: t(2026, 12, 10, 12, 10), snoozeCount: 1 });
    const entries = buildWidgetTimeline([snoozed], now);
    expect(entries[0].state.next?.fireAt).toBe(t(2026, 12, 10, 12, 10));
  });

  it('stops at the horizon and the entry cap', () => {
    const many = Array.from({ length: 80 }, (_, i) => item(`m${i}`, now + (i + 1) * 30 * 60_000));
    const entries = buildWidgetTimeline(many, now);
    expect(entries.length).toBeLessThanOrEqual(WIDGET_MAX_ENTRIES);
    expect(entries.every((e) => e.at <= now + WIDGET_HORIZON_MS)).toBe(true);
    expect(entries.map((e) => e.at)).toEqual([...entries.map((e) => e.at)].sort((a, b) => a - b));
  });

  it('ignores deleted and stopped reminders', () => {
    const gone = item('g', t(2026, 12, 10, 13), {}, { deletedAt: 1 });
    const stopped = item('s', t(2026, 12, 10, 14), {}, { status: 'stopped' });
    expect(buildWidgetTimeline([gone, stopped], now)).toHaveLength(1);
  });
});

describe('planWidgetTimeline', () => {
  const now = t(2026, 12, 10, 12);

  it('has the same entries as buildWidgetTimeline', () => {
    const items = [item('a', t(2026, 12, 10, 13)), item('b', t(2026, 12, 11, 9))];
    expect(planWidgetTimeline(items, now).entries).toEqual(buildWidgetTimeline(items, now));
  });

  it('is valid until the first midnight past the horizon on a quiet calendar', () => {
    const { entries, validUntil } = planWidgetTimeline([], now);
    expect(entries).toHaveLength(1);
    // Midnights come every day; the first one past the 48 h horizon is the first change the plan leaves out.
    expect(validUntil).toBe(t(2026, 12, 13));
    expect(validUntil).toBeGreaterThan(now + WIDGET_HORIZON_MS);
  });

  it('ends at the first change it leaves out when the entry cap is reached', () => {
    const many = Array.from({ length: 80 }, (_, i) => item(`m${i}`, now + (i + 1) * 15 * 60_000));
    const { entries, validUntil } = planWidgetTimeline(many, now);
    expect(entries).toHaveLength(WIDGET_MAX_ENTRIES);
    const last = entries[entries.length - 1];
    // The last entry's Next up is still ahead of it until validUntil, never after.
    expect(validUntil).toBeGreaterThan(last.at);
    expect(last.state.next?.fireAt).toBe(validUntil);
  });
});
