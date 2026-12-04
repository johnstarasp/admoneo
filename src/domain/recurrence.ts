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
      // Calendar-day difference, independent of DST (use UTC of the Y/M/D). Known limitation: the
      // cycle is anchored on startsAt's calendar day in the *current* zone, so after a time-zone
      // change across that day's boundary (a start near midnight) the cycle shifts by a day.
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

/**
 * The device's current IANA time zone (e.g. "Europe/Athens"): the zone occurrences are planned in.
 * Null when the runtime cannot name it; rows then record no zone and nothing is remapped.
 */
export function currentTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    return null;
  }
}

type WallClock = { year: number; month: number; day: number; hour: number; minute: number };
const wallClockFormats = new Map<string, Intl.DateTimeFormat>();

/** Calendar date and time of day of `ts` on the wall clock of time zone `tz`. Throws for an unknown zone. */
function wallClockIn(ts: number, tz: string): WallClock {
  let f = wallClockFormats.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      hourCycle: 'h23',
    });
    wallClockFormats.set(tz, f);
  }
  const parts = f.formatToParts(ts);
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value);
  return { year: part('year'), month: part('month'), day: part('day'), hour: part('hour') % 24, minute: part('minute') };
}

/**
 * The slot in the current time zone that a repeat's occurrence time stands for when it was planned
 * in another zone (`plannedTz`, recorded on the row). Repeats follow local wall-clock time, so the
 * 10:00 of a calendar day in Athens becomes the 10:00 of that calendar day in London.
 *
 * Undefined when there is nothing to remap: a one-time reminder (an absolute instant), a row with no
 * recorded zone (planned before zones were recorded: treated as planned here), a row planned in the
 * current zone (so a rule edit never remaps), or a time that was not at the rule's time of day where
 * it was planned (an earlier rule) or maps to no slot of the schedule.
 */
export function localSlotOf(
  s: Schedule,
  scheduledAt: number,
  plannedTz: string | null,
  zone: string | null = currentTimeZone(),
): number | undefined {
  if (s.type === 'once' || plannedTz === null || zone === null || plannedTz === zone) return undefined;
  const { hour, minute } = s.rule.time;
  let w: WallClock;
  try {
    w = wallClockIn(scheduledAt, plannedTz);
  } catch {
    return undefined; // a zone id this device does not know
  }
  if (w.hour !== hour || w.minute !== minute) return undefined;
  const slot = new Date(w.year, w.month - 1, w.day, hour, minute).getTime();
  return slot !== scheduledAt && isOnSchedule(s, slot) ? slot : undefined;
}
