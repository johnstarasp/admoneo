import type { Occurrence, Reminder } from './types';

export type HomeItem = { reminder: Reminder; occurrence: Occurrence };

export type HomeSections = {
  nextUp: HomeItem | null;
  today: HomeItem[];
  tomorrow: HomeItem[];
  later: HomeItem[];
};

/** Local midnight of the day containing `ms` (DST-safe). */
export function startOfDay(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Local midnight `days` calendar days after the day containing `ms`. */
export function addDays(ms: number, days: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days).getTime();
}

const byFireAt = (a: HomeItem, b: HomeItem) => a.occurrence.fireAt - b.occurrence.fireAt;

export function buildHome(items: HomeItem[], now: number): HomeSections {
  const todayStart = startOfDay(now);
  const tomorrowStart = addDays(now, 1);
  const dayAfterStart = addDays(now, 2);

  const live = items.filter(
    ({ reminder, occurrence }) =>
      reminder.deletedAt === null && occurrence.deletedAt === null && occurrence.reminderId === reminder.id,
  );
  const doneToday = live
    .filter(
      ({ occurrence: o }) =>
        o.status === 'done' && o.completedAt !== null && o.completedAt >= todayStart && o.completedAt < tomorrowStart,
    )
    .sort((a, b) => (a.occurrence.completedAt ?? 0) - (b.occurrence.completedAt ?? 0));
  const pending = live
    .filter(({ reminder, occurrence }) => reminder.status === 'active' && occurrence.status === 'pending')
    .sort(byFireAt);

  const nextUp = pending.find((i) => i.occurrence.fireAt > now) ?? null;
  const rest = pending.filter((i) => i !== nextUp);

  const overdue = rest.filter((i) => i.occurrence.fireAt <= now);
  const upcomingToday = rest.filter((i) => i.occurrence.fireAt > now && i.occurrence.fireAt < tomorrowStart);
  const tomorrow = rest.filter(
    (i) => i.occurrence.fireAt >= tomorrowStart && i.occurrence.fireAt < dayAfterStart,
  );
  const later = rest.filter((i) => i.occurrence.fireAt >= dayAfterStart);

  return { nextUp, today: [...overdue, ...upcomingToday, ...doneToday], tomorrow, later };
}

/** Today's reminders still to do: overdue, later today, and Next up when it is due today. Done ones never count. */
export function openTodayCount(home: HomeSections, now: number): number {
  const open = home.today.filter((i) => i.occurrence.status !== 'done').length;
  const nextUpToday = home.nextUp !== null && home.nextUp.occurrence.fireAt < addDays(now, 1) ? 1 : 0;
  return open + nextUpToday;
}
