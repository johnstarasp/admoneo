import { type HomeItem, startOfDay } from './home';
import type { Occurrence } from './types';

export type HistoryFilter = 'all' | 'done' | 'missed';
export type HistoryGroup = { dayStart: number; items: HomeItem[] };

export const HISTORY_RETENTION_DAYS = 90;
const DAY_MS = 86_400_000;

/**
 * The moment an occurrence entered history: completion time for done; for skipped, its slot or the
 * moment it was skipped, whichever came first (a skip ahead of time counts at once); otherwise its slot.
 */
export function historyTime(o: Occurrence): number {
  if (o.completedAt === null) return o.scheduledAt;
  if (o.status === 'done') return o.completedAt;
  if (o.status === 'skipped') return Math.min(o.scheduledAt, o.completedAt);
  return o.scheduledAt;
}

/** History membership: the occurrence's history moment has arrived (done or skipped early counts at once). */
export function isInHistoryWindow(o: Occurrence, now: number): boolean {
  return historyTime(o) <= now;
}

export function isPrunable(o: Occurrence, now: number): boolean {
  if (o.status === 'pending') return false;
  return historyTime(o) < now - HISTORY_RETENTION_DAYS * DAY_MS;
}

/** Case-, diacritic- and final-sigma-insensitive search key (fixed-locale lower-case, ς → σ). */
export function normalizeForSearch(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ');
}

/**
 * Missed: a repeat closed as missed, or any reminder still open whose (snoozed) time has passed without Done. Such
 * an open one stays on Home as overdue too, and leaves Missed for Done once it is ticked.
 */
export function isMissed(o: Occurrence, now: number): boolean {
  return o.status === 'missed' || (o.status === 'pending' && o.fireAt <= now);
}

function matchesFilter(o: Occurrence, filter: HistoryFilter, now: number): boolean {
  if (o.status === 'pending' && !isMissed(o, now)) return false;
  if (filter === 'all') return true;
  if (filter === 'missed') return isMissed(o, now);
  return o.status === filter;
}

export function buildHistory(
  items: HomeItem[],
  filter: HistoryFilter,
  query: string,
  now: number,
): HistoryGroup[] {
  const q = normalizeForSearch(query.trim());
  const selected = items
    .filter(
      ({ reminder, occurrence: o }) =>
        reminder.deletedAt === null &&
        o.deletedAt === null &&
        isInHistoryWindow(o, now) && // done/skipped early count now; missed future rows do not
        matchesFilter(o, filter, now) &&
        !isPrunable(o, now) &&
        (q === '' || normalizeForSearch(reminder.title).includes(q)),
    )
    .sort((a, b) => historyTime(b.occurrence) - historyTime(a.occurrence));

  const groups: HistoryGroup[] = [];
  for (const item of selected) {
    const dayStart = startOfDay(historyTime(item.occurrence));
    const last = groups[groups.length - 1];
    if (last && last.dayStart === dayStart) last.items.push(item);
    else groups.push({ dayStart, items: [item] });
  }
  return groups;
}
