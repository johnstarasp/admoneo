import type { TimeOfDay, Weekday } from '../types';

/** A repeat the app supports, shaped like the edit sheet's repeat setting (time and day of month come from `at`). */
export type QuickRepeat =
  | { kind: 'daily' }
  | { kind: 'weekdays' }
  | { kind: 'weekly'; days: Weekday[] }
  | { kind: 'monthly' }
  | { kind: 'everyNDays'; interval: number };

/** A span of the original text, `end` exclusive. */
export type TextRange = { start: number; end: number };

export type CalendarDate = { year: number; month: number; day: number }; // month 1–12

export type QuickParseResult = {
  /** The text with the understood words taken out. */
  title: string;
  /** The resolved first moment (local ms). */
  at: number;
  date: CalendarDate;
  time: TimeOfDay;
  repeat?: QuickRepeat;
  /** The understood words, in the original text. */
  matchedRanges: TextRange[];
};

export type QuickParseLanguage = 'en' | 'el';

export type QuickParseOptions = {
  now: number;
  /** The app language: with a 12-hour clock, English reads numeric dates month-first (5/1 = May 1). */
  lang: QuickParseLanguage;
  uses24h: boolean;
};

export type Meridiem = 'am' | 'pm';
export type Period = 'morning' | 'noon' | 'afternoon' | 'evening' | 'night' | 'midnight';

/**
 * A clock time as typed. `literal`: no am/pm reading needed (0, 13–23, 12, a leading zero, or am/pm given).
 * `minute` may be negative ("7 παρά τέταρτο": 7, −15).
 */
export type ClockTime = { hour: number; minute: number; meridiem?: Meridiem; literal: boolean };

export type DaySpec =
  | { kind: 'offset'; days: number }
  | { kind: 'weekday'; weekday: Weekday; next: boolean }
  | { kind: 'date'; day: number; month: number; year?: number } // month 0–11
  | { kind: 'monthDay'; day: number };

export type RepeatSpec =
  | { kind: 'daily' }
  | { kind: 'weekdays' }
  | { kind: 'weekly'; days: Weekday[] }
  | { kind: 'monthly'; day?: number }
  | { kind: 'everyNDays'; interval: number };

export type Part =
  | { type: 'day'; day: DaySpec }
  | { type: 'time'; time: ClockTime }
  | { type: 'period'; period: Period }
  | { type: 'after'; minutes: number }
  | { type: 'repeat'; repeat: RepeatSpec }
  /** A repeat the app cannot represent: the whole text is not understood. */
  | { type: 'unsupported' };

export type PartType = Part['type'];

/** What the rules understood, at most one of each. */
export type Parts = {
  day?: DaySpec;
  time?: ClockTime;
  period?: Period;
  after?: number;
  repeat?: RepeatSpec;
};

export type Token = {
  /** Folded text (lower case, no accents, σ for ς, no dots in words): what rules match. */
  text: string;
  /** Range in the original text. */
  start: number;
  end: number;
};
