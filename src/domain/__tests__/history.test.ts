import { occurrenceId } from '../ids';
import type { HomeItem } from '../home';
import { buildHistory, HISTORY_RETENTION_DAYS, isPrunable, normalizeForSearch } from '../history';
import type { Occurrence } from '../types';

const t = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const DAY = 86_400_000;

const item = (id: string, title: string, scheduledAt: number, o: Partial<Occurrence> = {}): HomeItem => ({
  reminder: {
    id,
    title,
    note: null,
    alertMode: 'notification',
    schedule: { type: 'once', dueAt: scheduledAt },
    snoozeMinutes: 10,
    status: 'active',
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    noteId: null,
  },
  occurrence: {
    id: occurrenceId(id, scheduledAt),
    reminderId: id,
    scheduledAt,
    fireAt: scheduledAt,
    status: 'done',
    snoozeCount: 0,
    completedAt: scheduledAt,
    updatedAt: 0,
    deletedAt: null,
    plannedTz: 'Europe/Athens',
    ...o,
  },
});

describe('buildHistory', () => {
  const now = t(2026, 12, 3, 12);
  const items = [
    item('a', 'Καφές', t(2026, 12, 1, 9)),
    item('b', 'Pills', t(2026, 12, 2, 9), { status: 'missed', completedAt: null }),
    item('c', 'Gym', t(2026, 12, 2, 18), { status: 'skipped', completedAt: null }),
    item('d', 'Water', t(2026, 12, 3, 9)),
    item('e', 'Pending', t(2026, 12, 3, 10), { status: 'pending', completedAt: null }),
  ];

  it('all: non-pending, grouped by day, newest first', () => {
    const groups = buildHistory(items, 'all', '', now);
    expect(groups.map((g) => g.dayStart)).toEqual([t(2026, 12, 3), t(2026, 12, 2), t(2026, 12, 1)]);
    expect(groups.map((g) => g.items.map((i) => i.reminder.id))).toEqual([['d'], ['c', 'b'], ['a']]);
  });

  it('missed filter only returns missed', () => {
    const groups = buildHistory(items, 'missed', '', now);
    const all = groups.flatMap((g) => g.items);
    expect(all.map((i) => i.reminder.id)).toEqual(['b']);
  });

  it('done filter only returns done', () => {
    const all = buildHistory(items, 'done', '', now).flatMap((g) => g.items);
    expect(all.map((i) => i.reminder.id)).toEqual(['d', 'a']);
  });

  it('query is case- and diacritic-insensitive', () => {
    const all = buildHistory(items, 'all', 'καφε', now).flatMap((g) => g.items);
    expect(all.map((i) => i.reminder.title)).toEqual(['Καφές']);
    expect(buildHistory(items, 'all', '  PILL ', now).flatMap((g) => g.items).map((i) => i.reminder.id)).toEqual([
      'b',
    ]);
  });

  it('folds the Greek final sigma so a typed-ahead query matches', () => {
    const all = buildHistory(items, 'all', 'καφεσ', now).flatMap((g) => g.items);
    expect(all.map((i) => i.reminder.title)).toEqual(['Καφές']);
    expect(normalizeForSearch('ΚΑΦΕΣ')).toBe(normalizeForSearch('Καφές'));
  });

  it('excludes deleted occurrences and items past retention', () => {
    const old = item('old', 'Old', now - (HISTORY_RETENTION_DAYS + 1) * DAY);
    const del = item('del', 'Del', t(2026, 12, 3, 8), { deletedAt: 1 });
    const all = buildHistory([old, del], 'all', '', now).flatMap((g) => g.items);
    expect(all).toEqual([]);
  });
});

describe('isPrunable', () => {
  const now = t(2026, 12, 3, 12);
  it('prunes finished occurrences older than retention', () => {
    expect(HISTORY_RETENTION_DAYS).toBe(90);
    const o = item('x', 'X', now - 91 * DAY).occurrence;
    expect(isPrunable(o, now)).toBe(true);
    expect(isPrunable(item('x', 'X', now - 10 * DAY).occurrence, now)).toBe(false);
  });
  it('never prunes pending', () => {
    const o = item('x', 'X', now - 200 * DAY, { status: 'pending', completedAt: null }).occurrence;
    expect(isPrunable(o, now)).toBe(false);
  });
});

describe('buildHistory — settled ahead of time', () => {
  it('shows done-early and skipped-ahead items under the day they were settled', () => {
    const now = t(2026, 12, 3, 12);
    const items = [
      item('past', 'Past', t(2026, 12, 3, 9)),
      item('ahead', 'Ahead', t(2026, 12, 4, 9), { completedAt: now }),
      item('skip', 'Skipped ahead', t(2026, 12, 4, 9), { status: 'skipped', completedAt: now - 60_000 }),
      item('legacy', 'Old skip ahead', t(2026, 12, 4, 9), { status: 'skipped', completedAt: null }),
      item('miss', 'Missed ahead', t(2026, 12, 4, 10), { status: 'missed', completedAt: null }),
    ];
    const groups = buildHistory(items, 'all', '', now);
    expect(groups).toHaveLength(1);
    expect(groups[0].dayStart).toBe(t(2026, 12, 3));
    expect(groups[0].items.map((i) => i.reminder.title)).toEqual(['Ahead', 'Skipped ahead', 'Past']);
  });

  it('a skipped overdue occurrence stays at its own slot; Done and Missed filters leave skipped out', () => {
    const now = t(2026, 12, 3, 12);
    const items = [
      item('late', 'Skipped late', t(2026, 12, 2, 9), { status: 'skipped', completedAt: now - 60_000 }),
      item('ahead', 'Skipped ahead', t(2026, 12, 4, 9), { status: 'skipped', completedAt: now - 60_000 }),
    ];
    const all = buildHistory(items, 'all', '', now);
    expect(all.map((g) => [g.dayStart, g.items.map((i) => i.reminder.id)])).toEqual([
      [t(2026, 12, 3), ['ahead']],
      [t(2026, 12, 2), ['late']],
    ]);
    expect(buildHistory(items, 'done', '', now)).toEqual([]);
    expect(buildHistory(items, 'missed', '', now)).toEqual([]);
  });
});
