import type { Weekday } from '../types';

import { foldWord } from './normalize';
import type { Meridiem, Period } from './types';

export type Phrase = string[];

/** The words of one language, folded (see `foldWord`). Rules try each language's vocabulary in turn. */
export type Vocabulary = {
  /** today, tomorrow, the day after tomorrow, tonight (today + evening), this morning … */
  relativeDays: { words: Phrase; days: number; period?: Period }[];
  weekdays: Record<string, Weekday>;
  /** Short forms ("fri", "παρ"): understood only after a lead word, so "Sun cream" stays a title. */
  weekdayAbbreviations: Record<string, Weekday>;
  /** "mondays", "δευτερες": a repeat after a lead ("on Mondays", "τις Δευτέρες"). */
  weekdayPlurals: Record<string, Weekday>;
  /** Optional words before a weekday or a date: on, by, this; την, τη, το. */
  dayLeads: Phrase[];
  /** "next Friday", "την επόμενη Παρασκευή": always after today. */
  nextLeads: Phrase[];
  months: Record<string, number>;
  /** "5 of January". */
  of: Phrase[];
  /** Before a numeric date or "5 Jan": on, on the; στις, την. */
  dateLeads: Phrase[];
  /** "on the 5th", "την 5η": the next such day of a month. `plain`: also without an ordinal ending. */
  monthDayLeads: { words: Phrase; plain: boolean }[];
  /** After "every month": "on the 5th", "στις 5". `plain`: also without an ordinal ending. */
  monthlyDayLeads: { words: Phrase; plain: boolean }[];
  /** at, στις. */
  timeLeads: Phrase[];
  meridiems: Record<string, Meridiem>;
  oclock: Phrase[];
  /** "και μισή" (+30), "παρά τέταρτο" (−15). */
  minuteWords: { words: Phrase; minute: number }[];
  /** A part of the day with its lead: "in the morning", "at night", "το βράδυ". */
  periods: { words: Phrase; period: Period }[];
  /** A part of the day right after a day word: "tomorrow morning", "αύριο πρωί". */
  barePeriods: Record<string, Period>;
  /** in, σε. */
  afterLeads: Phrase[];
  units: Record<string, 'minute' | 'hour' | 'day' | 'week'>;
  /** "in 20m", "in 2h". */
  compactUnits: Record<string, 'minute' | 'hour'>;
  /** "in an hour" (1), "in five minutes", "σε δύο ώρες". */
  numbers: Record<string, number>;
  /** "in half an hour", "σε μισή ώρα". */
  halfHour: Phrase[];
  every: Phrase[];
  and: string[];
  dayWords: string[];
  daysWords: string[];
  weekWords: string[];
  monthWords: string[];
  /** "every weekday", "κάθε καθημερινή". */
  weekdayWords: string[];
  /** "on weekdays", "τις καθημερινές". */
  weekdaysPhrases: Phrase[];
  /** Repeats on their own: understood at the end of the text or before a time ("Vitamins daily"), not in "Monthly report". */
  dailyAdverbs: string[];
  weeklyAdverbs: string[];
  monthlyAdverbs: string[];
  adverbFollowers: string[];
  /** "every other day", "μέρα παρά μέρα". */
  everyOtherDay: Phrase[];
  /** "on the 5th of every month", "στις 5 κάθε μήνα": after the day, a monthly repeat. */
  ofEveryMonth: Phrase[];
  /** "every 5th of the month", "κάθε 5 του μήνα": after "every" and the day. */
  ofTheMonth: Phrase[];
  /** Words that, after "every" (± a number), make a repeat the app cannot represent. */
  unsupportedUnits: string[];
  unsupportedAdverbs: string[];
  unsupportedPhrases: Phrase[];
  /** Words after a number that make it a quantity, not a date ("1/2 kg"). */
  quantityUnits: string[];
};

const f = foldWord;

/** Space-separated words, folded. */
export const words = (list: string): string[] => list.split(' ').map(f);
export const phrases = (...list: string[]): Phrase[] => list.map(words);
export const table = <T>(entries: [string, T][]): Record<string, T> =>
  Object.fromEntries(entries.flatMap(([keys, value]) => words(keys).map((k) => [k, value] as const)));
