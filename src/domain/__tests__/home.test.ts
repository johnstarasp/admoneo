import { occurrenceId } from '../ids';
import { buildHome, openTodayCount, type HomeItem } from '../home';
import type { Occurrence, Reminder } from '../types';

const t = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();

const item = (id: string, scheduledAt: number, o: Partial<Occurrence> = {}, r: Partial<Reminder> = {}): HomeItem => ({
  reminder: {
    id,
    title: id,
    note: null,
    alertMode: 'alarm',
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
const ids = (xs: HomeItem[]) => xs.map((x) => x.reminder.id);

describe('buildHome', () => {
  const now = t(2026, 12, 3, 12);

  it('sections and ordering', () => {
    const items = [
      item('upcomingLate', t(2026, 12, 3, 18)),
      item('next', t(2026, 12, 3, 13)),
      item('overdueNewer', t(2026, 12, 3, 11)),
      item('overdueOld', t(2026, 12, 1, 9)),
      item('doneToday', t(2026, 12, 3, 8), { status: 'done', completedAt: t(2026, 12, 3, 8, 5) }, { status: 'completed' }),
      item('doneYesterday', t(2026, 12, 2, 8), { status: 'done', completedAt: t(2026, 12, 2, 8, 5) }),
      item('missed', t(2026, 12, 3, 7), { status: 'missed' }),
      item('tomorrow', t(2026, 12, 4, 9)),
      item('later', t(2026, 12, 6, 9)),
      item('upcomingSoon', t(2026, 12, 3, 15)),
    ];
    const h = buildHome(items, now);
    expect(h.nextUp && h.nextUp.reminder.id).toBe('next');
    expect(ids(h.today)).toEqual(['overdueOld', 'overdueNewer', 'upcomingSoon', 'upcomingLate', 'doneToday']);
    expect(ids(h.tomorrow)).toEqual(['tomorrow']);
    expect(ids(h.later)).toEqual(['later']);
  });

  it('nextUp uses fireAt (snoozed)', () => {
    const items = [
      item('a', t(2026, 12, 3, 14)),
      item('snoozed', t(2026, 12, 3, 11), { fireAt: t(2026, 12, 3, 12, 10), snoozeCount: 1 }),
    ];
    const h = buildHome(items, now);
    expect(h.nextUp?.reminder.id).toBe('snoozed');
    expect(ids(h.today)).toEqual(['a']);
  });

  it('nextUp null when nothing upcoming', () => {
    const h = buildHome([item('overdue', t(2026, 12, 3, 9))], now);
    expect(h.nextUp).toBeNull();
    expect(ids(h.today)).toEqual(['overdue']);
  });

  it('ignores stopped/deleted reminders and deleted occurrences', () => {
    const items = [
      item('stopped', t(2026, 12, 3, 14), {}, { status: 'stopped' }),
      item('deletedR', t(2026, 12, 3, 14), {}, { deletedAt: 1 }),
      item('deletedO', t(2026, 12, 3, 14), { deletedAt: 1 }),
    ];
    const h = buildHome(items, now);
    expect(h.nextUp).toBeNull();
    expect([...h.today, ...h.tomorrow, ...h.later]).toEqual([]);
  });
});

describe('openTodayCount', () => {
  const now = t(2026, 12, 3, 12);

  it('counts overdue, later-today and a Next up due today; never done ones or other days', () => {
    const items = [
      item('overdue', t(2026, 12, 2, 9)),
      item('soon', t(2026, 12, 3, 13)),
      item('later', t(2026, 12, 3, 18)),
      item('done', t(2026, 12, 3, 8), { status: 'done', completedAt: t(2026, 12, 3, 8, 5) }),
      item('tomorrow', t(2026, 12, 4, 9)),
    ];
    expect(openTodayCount(buildHome(items, now), now)).toBe(3);
  });

  it('is zero when only done ones are left today, even with a Next up tomorrow', () => {
    const items = [
      item('done', t(2026, 12, 3, 8), { status: 'done', completedAt: t(2026, 12, 3, 8, 5) }),
      item('tomorrow', t(2026, 12, 4, 9)),
    ];
    expect(openTodayCount(buildHome(items, now), now)).toBe(0);
  });
});
