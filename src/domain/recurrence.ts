import type { Recurrence, Schedule, TimeOfDay } from './types';

const MAX_DAYS = 366 * 8; // loop guard (monthly/yearly gaps are far smaller)
const MS_DAY_APPROX = 86_400_000;
const MINUTE = 60_000;

/** `ts` floored to its whole minute. Occurrence times are minute-granular, so starts are too. */
export function startOfMinute(ts: number): number {
  return Math.floor(ts / MINUTE) * MINUTE;
}

function at(day: Date, time: TimeOfDay): number {
  const d = new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.hour, time.minute, 0, 0);
  return d.getTime();
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function matchesDay(rule: Recurrence, day: Date, startDay: Date): boolean {
  switch (rule.kind) {
    case 'daily':
      return true;
    case 'weekdays':
      return day.getDay() >= 1 && day.getDay() <= 5;
    case 'weekly':
      return rule.days.includes(day.getDay() as 0);
    case 'monthly':
      return day.getDate() === Math.min(rule.dayOfMonth, daysInMonth(day.getFullYear(), day.getMonth()));
    case 'everyNDays': {
      // calendar-day difference, independent of DST (use UTC of the Y/M/D)
      const diff = Math.round(
        (Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) -
          Date.UTC(startDay.getFullYear(), startDay.getMonth(), startDay.getDate())) /
          MS_DAY_APPROX,
      );
      return diff >= 0 && diff % rule.interval === 0;
    }
  }
}

export function nextTimes(schedule: Schedule, after: number, count: number): number[] {
  if (!(count > 0)) return [];
  if (schedule.type === 'once') {
    return schedule.dueAt > after ? [schedule.dueAt] : [];
  }
  const { rule } = schedule;
  // A start with seconds (e.g. "in 30 min" taken at hh:mm:42) still counts its own minute's slot.
  const startsAt = startOfMinute(schedule.startsAt);
  if (rule.kind === 'weekly' && rule.days.length === 0) return [];
  if (rule.kind === 'everyNDays' && !(rule.interval >= 1)) return [];
  if (rule.kind === 'monthly' && !(rule.dayOfMonth >= 1)) return [];

  const lower = Math.max(after, startsAt - 1); // strictly greater than this
  const startDay = new Date(startsAt);
  const out: number[] = [];
  const day = new Date(lower);
  day.setHours(0, 0, 0, 0);
  let guard = 0;
  while (out.length < count && guard++ < MAX_DAYS * Math.max(1, count)) {
    if (matchesDay(rule, day, startDay)) {
      const when = at(day, rule.time);
      if (when > lower) out.push(when);
    }
    day.setDate(day.getDate() + 1);
  }
  return out;
}

/** Whether `scheduledAt` is one of the schedule's slots in the current local time zone. */
export function isOnSchedule(s: Schedule, scheduledAt: number): boolean {
  if (s.type === 'once') return s.dueAt === scheduledAt;
  return nextTimes(s, scheduledAt - 1, 1)[0] === scheduledAt;
}
