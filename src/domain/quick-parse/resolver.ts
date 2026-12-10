import { startOfMinute } from '../recurrence';
import type { TimeOfDay, Weekday } from '../types';

import {
  DEFAULT_TIME,
  LAST_AFTERNOON_HOUR,
  MAX_DAYS_AHEAD,
  MAX_YEARS_AHEAD,
  PERIOD_TIME,
} from './constants';
import type { ClockTime, DaySpec, Parts, Period, QuickRepeat, RepeatSpec } from './types';

const MINUTE = 60_000;

type Day = { y: number; m: number; d: number };

const dayOf = (date: Date): Day => ({ y: date.getFullYear(), m: date.getMonth(), d: date.getDate() });
const addDays = (day: Day, n: number): Day => dayOf(new Date(day.y, day.m, day.d + n));
const weekdayOf = (day: Day): Weekday => new Date(day.y, day.m, day.d).getDay() as Weekday;
const isValid = (y: number, m: number, d: number): boolean => new Date(y, m, d).getDate() === d && d >= 1;
const compareDays = (a: Day, b: Day): number => a.y - b.y || a.m - b.m || a.d - b.d;
/** Wall-clock time on a calendar day (a time in a DST gap becomes the time the clock shows). */
const atTime = (day: Day, time: TimeOfDay): number => new Date(day.y, day.m, day.d, time.hour, time.minute).getTime();

/** A time to use as it is, or an hour 1–11 that could be morning or afternoon. */
type TimeChoice = { fixed: TimeOfDay } | { options: [TimeOfDay, TimeOfDay]; daytime: TimeOfDay };

const hourInPeriod = (hour: number, period: Period): number => {
  switch (period) {
    case 'morning':
      return hour;
    case 'noon':
      return hour >= 11 ? hour : hour + 12;
    case 'afternoon':
    case 'evening':
      return hour + 12;
    case 'night':
      return hour >= 7 ? hour + 12 : hour;
    case 'midnight':
      return hour;
  }
};

const timeChoice = (time: ClockTime | undefined, period: Period | undefined): TimeChoice => {
  if (!time) return { fixed: period ? PERIOD_TIME[period] : DEFAULT_TIME };
  const { hour, minute } = time;
  if (hour === 12 && !time.meridiem && (period === 'midnight' || period === 'night')) return { fixed: { hour: 0, minute } };
  if (time.meridiem) return { fixed: { hour: (hour % 12) + (time.meridiem === 'pm' ? 12 : 0), minute } };
  if (time.literal) return { fixed: { hour, minute } };
  if (period) return { fixed: { hour: hourInPeriod(hour, period), minute } };
  return {
    options: [
      { hour, minute },
      { hour: hour + 12, minute },
    ],
    daytime: { hour: hour <= LAST_AFTERNOON_HOUR ? hour + 12 : hour, minute },
  };
};

/** Today: the time if it is still ahead (an hour 1–11: whichever reading comes next), else null. */
const laterToday = (today: Day, choice: TimeChoice, now: number): number | null => {
  const candidates = 'fixed' in choice ? [choice.fixed] : choice.options;
  for (const c of candidates) {
    const t = atTime(today, c);
    if (t > now) return t;
  }
  return null;
};

/** Another day, or a repeat: the daytime reading, so it does not depend on when it was typed. */
const steadyTime = (choice: TimeChoice): TimeOfDay => ('fixed' in choice ? choice.fixed : choice.daytime);

const onDay = (day: Day, today: Day, choice: TimeChoice, now: number): number | null =>
  compareDays(day, today) === 0 ? laterToday(today, choice, now) : atTime(day, steadyTime(choice));

/** The first day on or after today that passes `ok` (a date this year or later, a 5th of a month). */
const firstDay = (days: Day[], today: Day, choice: TimeChoice, now: number): number | null => {
  for (const day of days) {
    if (compareDays(day, today) < 0) continue;
    const t = onDay(day, today, choice, now);
    if (t !== null) return t;
  }
  return null;
};

const dateCandidates = (spec: Extract<DaySpec, { kind: 'date' }>, today: Day): Day[] => {
  const years = spec.year !== undefined ? [spec.year] : Array.from({ length: MAX_YEARS_AHEAD + 1 }, (_, k) => today.y + k);
  return years.filter((y) => isValid(y, spec.month, spec.day)).map((y) => ({ y, m: spec.month, d: spec.day }));
};

const monthDayCandidates = (day: number, today: Day): Day[] =>
  Array.from({ length: 12 * MAX_YEARS_AHEAD }, (_, k) => new Date(today.y, today.m + k, 1))
    .filter((first) => isValid(first.getFullYear(), first.getMonth(), day))
    .map((first) => ({ y: first.getFullYear(), m: first.getMonth(), d: day }));

/** A one-time reminder on a day. */
const resolveDay = (spec: DaySpec, today: Day, choice: TimeChoice, now: number): number | null => {
  switch (spec.kind) {
    case 'offset':
      return onDay(addDays(today, spec.days), today, choice, now);
    case 'weekday': {
      const delta = (spec.weekday - weekdayOf(today) + 7) % 7;
      if (delta === 0 && !spec.next) {
        const t = laterToday(today, choice, now);
        if (t !== null) return t;
      }
      return atTime(addDays(today, delta === 0 ? 7 : delta), steadyTime(choice));
    }
    case 'date':
      return firstDay(dateCandidates(spec, today), today, choice, now);
    case 'monthDay':
      return firstDay(monthDayCandidates(spec.day, today), today, choice, now);
  }
};

/** The calendar day a repeat starts from. */
const startDay = (spec: DaySpec, today: Day): Day | null => {
  switch (spec.kind) {
    case 'offset':
      return addDays(today, spec.days);
    case 'weekday': {
      const delta = (spec.weekday - weekdayOf(today) + 7) % 7;
      return addDays(today, delta === 0 && spec.next ? 7 : delta);
    }
    case 'date':
      return dateCandidates(spec, today).find((d) => compareDays(d, today) >= 0) ?? null;
    case 'monthDay':
      return today;
  }
};

const matches = (rule: QuickRepeat, monthDay: number, day: Day): boolean => {
  switch (rule.kind) {
    case 'daily':
    case 'everyNDays':
      return true;
    case 'weekdays': {
      const w = weekdayOf(day);
      return w >= 1 && w <= 5;
    }
    case 'weekly':
      return rule.days.includes(weekdayOf(day));
    case 'monthly':
      return day.d === monthDay;
  }
};

const resolveRepeat = (
  spec: RepeatSpec,
  daySpec: DaySpec | undefined,
  today: Day,
  choice: TimeChoice,
  now: number,
): { at: number; repeat: QuickRepeat } | null => {
  let start = today;
  let days = spec.kind === 'weekly' ? spec.days : [];
  let monthDay = spec.kind === 'monthly' ? spec.day : undefined;
  if (daySpec) {
    if (spec.kind === 'weekly' && days.length === 0 && daySpec.kind === 'weekday') days = [daySpec.weekday];
    else if (spec.kind === 'monthly' && monthDay === undefined && daySpec.kind === 'monthDay') monthDay = daySpec.day;
    else {
      const s = startDay(daySpec, today);
      if (!s) return null;
      start = s;
      if (spec.kind === 'monthly' && monthDay === undefined && daySpec.kind === 'date') monthDay = daySpec.day;
    }
  }
  if (spec.kind === 'weekly' && days.length === 0) days = [weekdayOf(start)];
  const rule: QuickRepeat =
    spec.kind === 'weekly'
      ? { kind: 'weekly', days: [...new Set(days)].sort((a, b) => a - b) }
      : spec.kind === 'monthly'
        ? { kind: 'monthly' }
        : spec;
  const dayOfMonth = monthDay ?? start.d;
  const time = steadyTime(choice);
  for (let k = 0; k <= MAX_DAYS_AHEAD; k++) {
    const day = addDays(start, k);
    if (!matches(rule, dayOfMonth, day)) continue;
    const at = atTime(day, time);
    if (at > now) return { at, repeat: rule };
  }
  return null;
};

/**
 * The first moment the understood parts stand for, after `now`; with the repeat when there is one.
 * Null when they name a time that has passed (an explicit "today at 9" at 10:00) or an impossible date.
 */
export const resolve = (parts: Parts, now: number): { at: number; repeat?: QuickRepeat } | null => {
  if (parts.after !== undefined) return { at: startOfMinute(now) + parts.after * MINUTE };
  if (!parts.day && !parts.time && !parts.period && !parts.repeat) return null;
  const today = dayOf(new Date(now));
  const choice = timeChoice(parts.time, parts.period);
  if (parts.repeat) return resolveRepeat(parts.repeat, parts.day, today, choice, now);
  let at: number | null;
  if (parts.day) at = resolveDay(parts.day, today, choice, now);
  else at = laterToday(today, choice, now) ?? laterToday(addDays(today, 1), choice, now);
  return at !== null && at > now ? { at } : null;
};
