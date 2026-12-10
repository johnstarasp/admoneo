import type { Weekday } from '../types';

import { MAX_INTERVAL_DAYS } from './constants';
import type { ClockTime, Meridiem, Part, PartType, Parts, RepeatSpec, TextRange, Token } from './types';
import type { Phrase, Vocabulary } from './vocabulary';
import { EL } from './vocabulary-el';
import { EN } from './vocabulary-en';

const VOCABULARIES: readonly Vocabulary[] = [EN, EL];

/** A phrase found at a token: where it ends (exclusive) and what it means. */
type Match = { end: number; parts: Part[] };
type Context = {
  /** Numeric dates read day-first (5/1 = 5 January). */
  dayFirst: boolean;
  /** Where the last understood phrase ended and whether it named a day ("tomorrow" + "morning"). */
  lastEnd: number;
  lastHadDay: boolean;
};
type Matcher = (t: Token[], i: number, v: Vocabulary, ctx: Context) => Match | null;

const ORDINAL = /^(\d{1,2})(st|nd|rd|th|η|ησ|ην|ο|ου)?$/;
const CLOCK = /^(\d{1,2})(?:([:.])(\d{2}))?(am|pm|πμ|μμ)?$/;
const NUMERIC_DATE = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/;
const YEAR = /^20\d\d$/;
const MERIDIEM_SUFFIX: Record<string, Meridiem> = { am: 'am', pm: 'pm', πμ: 'am', μμ: 'pm' };
/** Longest month per month index, in a leap year. */
const MONTH_LENGTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const text = (t: Token[], i: number): string | undefined => t[i]?.text;

/** The end of `words` when they start at `i`, or -1. */
const phraseEnd = (t: Token[], i: number, words: Phrase): number =>
  words.length > 0 && words.every((w, k) => text(t, i + k) === w) ? i + words.length : -1;

/** Ends of every phrase found at `i`, longest first. */
const phraseEnds = (t: Token[], i: number, list: readonly Phrase[]): number[] =>
  list
    .map((p) => phraseEnd(t, i, p))
    .filter((e) => e >= 0)
    .sort((a, b) => b - a);

/** Tries `core` after each lead found at `i` (longest first), then at `i` itself when the lead is optional. */
const withLeads = (
  t: Token[],
  i: number,
  leads: readonly Phrase[],
  core: (j: number) => Match | null,
  optional = true,
): Match | null => {
  for (const j of phraseEnds(t, i, leads)) {
    const m = core(j);
    if (m) return m;
  }
  return optional ? core(i) : null;
};

const ordinalAt = (t: Token[], i: number): { n: number; suffixed: boolean } | null => {
  const m = ORDINAL.exec(text(t, i) ?? '');
  return m ? { n: Number(m[1]), suffixed: m[2] !== undefined } : null;
};

const numberAt = (t: Token[], i: number, v: Vocabulary): number | null => {
  const s = text(t, i) ?? '';
  if (/^\d{1,3}$/.test(s)) return Number(s);
  return v.numbers[s] ?? null;
};

const validDayOfMonth = (day: number, month: number): boolean => day >= 1 && day <= MONTH_LENGTH[month];

// ---------------------------------------------------------------------------------------------- times

/**
 * A clock time at token `i`: "6pm", "18:30", "6:30 pm"; a bare hour ("6") or a dot ("18.30") only after a
 * lead ("at 6", "στις 18.30"). Then "o'clock" or "και μισή" may follow.
 */
const clockAt = (t: Token[], i: number, v: Vocabulary, afterLead: boolean): Match | null => {
  const m = CLOCK.exec(text(t, i) ?? '');
  if (!m) return null;
  const [, h, sep, mm, suffix] = m;
  const hour = Number(h);
  const minute = mm === undefined ? 0 : Number(mm);
  let end = i + 1;
  let meridiem: Meridiem | undefined = suffix ? MERIDIEM_SUFFIX[suffix] : undefined;
  if (!meridiem) {
    const next = v.meridiems[text(t, end) ?? ''];
    if (next) {
      meridiem = next;
      end++;
    }
  }
  if (sep === '.' && !afterLead) return null;
  if (sep === undefined && !meridiem && !afterLead) return null;
  if (minute > 59) return null;
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    return { end, parts: [{ type: 'time', time: { hour, minute, meridiem, literal: true } }] };
  }
  if (hour > 23) return null;
  const time: ClockTime = { hour, minute, literal: hour === 0 || hour >= 12 || h.startsWith('0') };
  const oclock = phraseEnds(t, end, v.oclock)[0];
  if (oclock !== undefined) end = oclock;
  if (mm === undefined) {
    for (const w of v.minuteWords) {
      const e = phraseEnd(t, end, w.words);
      if (e >= 0) {
        time.minute = w.minute;
        end = e;
        break;
      }
    }
  }
  return { end, parts: [{ type: 'time', time }] };
};

const timeMatcher: Matcher = (t, i, v) =>
  withLeads(t, i, v.timeLeads, (j) => clockAt(t, j, v, j > i), true);

const periodMatcher: Matcher = (t, i, v, ctx) => {
  for (const p of v.periods) {
    const end = phraseEnd(t, i, p.words);
    if (end >= 0) return { end, parts: [{ type: 'period', period: p.period }] };
  }
  const bare = v.barePeriods[text(t, i) ?? ''];
  if (bare && ctx.lastEnd === i && ctx.lastHadDay) return { end: i + 1, parts: [{ type: 'period', period: bare }] };
  return null;
};

// ----------------------------------------------------------------------------------------------- days

const relativeDayMatcher: Matcher = (t, i, v) => {
  for (const r of v.relativeDays) {
    const end = phraseEnd(t, i, r.words);
    if (end < 0) continue;
    const parts: Part[] = [{ type: 'day', day: { kind: 'offset', days: r.days } }];
    if (r.period) parts.push({ type: 'period', period: r.period });
    return { end, parts };
  }
  return null;
};

const weekdayAt = (t: Token[], i: number, v: Vocabulary, abbreviations: boolean): Weekday | null => {
  const s = text(t, i) ?? '';
  return v.weekdays[s] ?? (abbreviations ? v.weekdayAbbreviations[s] : undefined) ?? null;
};

const weekdayMatcher: Matcher = (t, i, v) => {
  for (const j of phraseEnds(t, i, v.nextLeads)) {
    const w = weekdayAt(t, j, v, true);
    if (w !== null) return { end: j + 1, parts: [{ type: 'day', day: { kind: 'weekday', weekday: w, next: true } }] };
  }
  for (const j of phraseEnds(t, i, v.dayLeads)) {
    const w = weekdayAt(t, j, v, true);
    if (w !== null) return { end: j + 1, parts: [{ type: 'day', day: { kind: 'weekday', weekday: w, next: false } }] };
  }
  const w = weekdayAt(t, i, v, false);
  return w === null ? null : { end: i + 1, parts: [{ type: 'day', day: { kind: 'weekday', weekday: w, next: false } }] };
};

const yearAfter = (t: Token[], i: number): { year?: number; end: number } =>
  YEAR.test(text(t, i) ?? '') ? { year: Number(text(t, i)), end: i + 1 } : { end: i };

const dateCore = (t: Token[], j: number, v: Vocabulary, ctx: Context): Match | null => {
  // 5/1, 5/1/2027
  const numeric = NUMERIC_DATE.exec(text(t, j) ?? '');
  if (numeric) {
    if (VOCABULARIES.some((x) => x.quantityUnits.includes(text(t, j + 1) ?? ''))) return null;
    const a = Number(numeric[1]);
    const b = Number(numeric[2]);
    const [day, month] = ctx.dayFirst ? [a, b - 1] : [b, a - 1];
    if (month < 0 || month > 11 || !validDayOfMonth(day, month)) return null;
    const y = numeric[3];
    const year = y === undefined ? undefined : y.length === 2 ? 2000 + Number(y) : Number(y);
    return { end: j + 1, parts: [{ type: 'day', day: { kind: 'date', day, month, ...(year ? { year } : {}) } }] };
  }
  // 5 Jan, 5th of January, 5 Ιανουαρίου
  const ord = ordinalAt(t, j);
  if (ord) {
    let k = j + 1;
    const of = phraseEnds(t, k, v.of)[0];
    if (of !== undefined) k = of;
    const month = v.months[text(t, k) ?? ''];
    if (month !== undefined) {
      if (!validDayOfMonth(ord.n, month)) return null;
      const { year, end } = yearAfter(t, k + 1);
      return { end, parts: [{ type: 'day', day: { kind: 'date', day: ord.n, month, ...(year ? { year } : {}) } }] };
    }
  }
  // Jan 5, January 5th
  const month = v.months[text(t, j) ?? ''];
  const after = ordinalAt(t, j + 1);
  if (month !== undefined && after) {
    if (!validDayOfMonth(after.n, month)) return null;
    const { year, end } = yearAfter(t, j + 2);
    return { end, parts: [{ type: 'day', day: { kind: 'date', day: after.n, month, ...(year ? { year } : {}) } }] };
  }
  return null;
};

const dateMatcher: Matcher = (t, i, v, ctx) => {
  const date = withLeads(t, i, v.dateLeads, (j) => dateCore(t, j, v, ctx));
  if (date) return date;
  // on the 5th, την 5η
  for (const lead of v.monthDayLeads) {
    const j = phraseEnd(t, i, lead.words);
    const ord = j >= 0 ? ordinalAt(t, j) : null;
    if (ord && (ord.suffixed || lead.plain) && ord.n >= 1 && ord.n <= 31) {
      return { end: j + 1, parts: [{ type: 'day', day: { kind: 'monthDay', day: ord.n } }] };
    }
  }
  return null;
};

/** in 20 minutes, in 2h, in half an hour, in 3 days; σε 20 λεπτά, σε μισή ώρα. */
const afterMatcher: Matcher = (t, i, v) =>
  withLeads(
    t,
    i,
    v.afterLeads,
    (j) => {
      const half = phraseEnds(t, j, v.halfHour)[0];
      if (half !== undefined) return { end: half, parts: [{ type: 'after', minutes: 30 }] };
      const compact = /^(\d{1,3})(\p{L}+)$/u.exec(text(t, j) ?? '');
      if (compact) {
        const unit = v.compactUnits[compact[2]];
        const n = Number(compact[1]);
        if (unit && n > 0) return { end: j + 1, parts: [{ type: 'after', minutes: unit === 'hour' ? n * 60 : n }] };
      }
      const n = numberAt(t, j, v);
      const unit = v.units[text(t, j + 1) ?? ''];
      if (n === null || n < 1 || !unit) return null;
      const end = j + 2;
      switch (unit) {
        case 'minute':
          return { end, parts: [{ type: 'after', minutes: n }] };
        case 'hour':
          return { end, parts: [{ type: 'after', minutes: n * 60 }] };
        case 'day':
          return { end, parts: [{ type: 'day', day: { kind: 'offset', days: n } }] };
        case 'week':
          return { end, parts: [{ type: 'day', day: { kind: 'offset', days: n * 7 } }] };
        default:
          return null;
      }
    },
    false,
  );

// -------------------------------------------------------------------------------------------- repeats

const repeat = (end: number, spec: RepeatSpec): Match => ({ end, parts: [{ type: 'repeat', repeat: spec }] });
const UNSUPPORTED: Part[] = [{ type: 'unsupported' }];

/** After an adverb ("Vitamins daily"): the end of the text, a lead word or a time; not "Monthly report". */
const adverbFits = (t: Token[], i: number, v: Vocabulary): boolean => {
  const next = text(t, i);
  return next === undefined || v.adverbFollowers.includes(next) || /^\d/.test(next);
};

/** "on the 5th", "στις 5" after "every month"; "στις 5 το απόγευμα" is a time instead. */
const monthDaySuffix = (t: Token[], i: number, v: Vocabulary): { day: number; end: number } | null => {
  for (const lead of v.monthlyDayLeads) {
    const j = phraseEnd(t, i, lead.words);
    const ord = j >= 0 ? ordinalAt(t, j) : null;
    if (!ord || ord.n < 1 || ord.n > 31 || !(ord.suffixed || lead.plain)) continue;
    const end = j + 1;
    const timeFollows =
      v.meridiems[text(t, end) ?? ''] !== undefined ||
      v.periods.some((p) => phraseEnd(t, end, p.words) >= 0) ||
      v.minuteWords.some((w) => phraseEnd(t, end, w.words) >= 0);
    if (!timeFollows) return { day: ord.n, end };
  }
  return null;
};

const weekdayListAt = (t: Token[], i: number, v: Vocabulary): { days: Weekday[]; end: number } | null => {
  const at = (k: number): Weekday | null => weekdayAt(t, k, v, true) ?? v.weekdayPlurals[text(t, k) ?? ''] ?? null;
  const first = at(i);
  if (first === null) return null;
  const days = [first];
  let end = i + 1;
  for (;;) {
    const k = v.and.includes(text(t, end) ?? '') ? end + 1 : end;
    const d = at(k);
    if (d === null) break;
    days.push(d);
    end = k + 1;
  }
  return { days, end };
};

const repeatMatcher: Matcher = (t, i, v) => {
  const otherDay = phraseEnds(t, i, v.everyOtherDay)[0];
  if (otherDay !== undefined) return repeat(otherDay, { kind: 'everyNDays', interval: 2 });
  if (v.unsupportedAdverbs.includes(text(t, i) ?? '')) return { end: i + 1, parts: UNSUPPORTED };

  // on the 1st of every month, στις 15 κάθε μήνα
  for (const j of phraseEnds(t, i, [...v.monthDayLeads.map((l) => l.words), ...v.dateLeads, ...v.timeLeads])) {
    const ord = ordinalAt(t, j);
    const end = ord ? phraseEnds(t, j + 1, v.ofEveryMonth)[0] : undefined;
    if (ord && end !== undefined && ord.n >= 1 && ord.n <= 31) return repeat(end, { kind: 'monthly', day: ord.n });
  }

  // on Mondays, τις Δευτέρες
  for (const j of phraseEnds(t, i, v.dayLeads)) {
    const plural = v.weekdayPlurals[text(t, j) ?? ''];
    if (plural !== undefined) {
      const list = weekdayListAt(t, j, v);
      if (list) return repeat(list.end, { kind: 'weekly', days: list.days });
    }
  }

  const weekdaysEnd = phraseEnds(t, i, v.weekdaysPhrases)[0];
  if (weekdaysEnd !== undefined) return repeat(weekdaysEnd, { kind: 'weekdays' });

  const word = text(t, i) ?? '';
  if (v.dailyAdverbs.includes(word) && adverbFits(t, i + 1, v)) return repeat(i + 1, { kind: 'daily' });
  if (v.weeklyAdverbs.includes(word) && adverbFits(t, i + 1, v)) return weekly(t, i + 1, v);
  if (v.monthlyAdverbs.includes(word) && adverbFits(t, i + 1, v)) return monthly(t, i + 1, v);

  for (const j of phraseEnds(t, i, v.every)) {
    const m = afterEvery(t, j, v);
    if (m) return m;
  }
  return null;
};

/** "every week" + optional "on Friday" / "την Τρίτη". */
const weekly = (t: Token[], end: number, v: Vocabulary): Match => {
  for (const j of phraseEnds(t, end, v.dayLeads)) {
    const list = weekdayListAt(t, j, v);
    if (list) return repeat(list.end, { kind: 'weekly', days: list.days });
  }
  return repeat(end, { kind: 'weekly', days: [] });
};

/** "every month" + optional "on the 5th" / "στις 5". */
const monthly = (t: Token[], end: number, v: Vocabulary): Match => {
  const suffix = monthDaySuffix(t, end, v);
  return suffix ? repeat(suffix.end, { kind: 'monthly', day: suffix.day }) : repeat(end, { kind: 'monthly' });
};

/** What follows "every" / "κάθε" at `j`. */
const afterEvery = (t: Token[], j: number, v: Vocabulary): Match | null => {
  const word = text(t, j) ?? '';
  if (v.unsupportedUnits.includes(word)) return { end: j + 1, parts: UNSUPPORTED };
  if (v.dayWords.includes(word)) return repeat(j + 1, { kind: 'daily' });
  if (v.weekdayWords.includes(word)) return repeat(j + 1, { kind: 'weekdays' });
  if (v.weekWords.includes(word)) return weekly(t, j + 1, v);
  if (v.monthWords.includes(word)) return monthly(t, j + 1, v);
  const list = weekdayListAt(t, j, v);
  if (list) return repeat(list.end, { kind: 'weekly', days: list.days });

  // every 5th of the month, κάθε 15 του μήνα
  const ord = ordinalAt(t, j);
  const ofMonth = ord ? phraseEnds(t, j + 1, v.ofTheMonth)[0] : undefined;
  if (ord && ofMonth !== undefined && ord.n >= 1 && ord.n <= 31) return repeat(ofMonth, { kind: 'monthly', day: ord.n });

  // every 3 days; every 2 weeks / hours (unsupported)
  const n = numberAt(t, j, v);
  const unit = text(t, j + 1) ?? '';
  if (n === null) return null;
  if (v.daysWords.includes(unit)) {
    if (n === 1) return repeat(j + 2, { kind: 'daily' });
    if (n < 1 || n > MAX_INTERVAL_DAYS) return { end: j + 2, parts: UNSUPPORTED };
    return repeat(j + 2, { kind: 'everyNDays', interval: n });
  }
  if (v.weekWords.includes(unit) && n === 1) return weekly(t, j + 2, v);
  if (v.monthWords.includes(unit) && n === 1) return monthly(t, j + 2, v);
  if (v.unsupportedUnits.includes(unit) || v.weekWords.includes(unit) || v.monthWords.includes(unit)) {
    return { end: j + 2, parts: UNSUPPORTED };
  }
  return null;
};

// ------------------------------------------------------------------------------------------- collect

/** Tried in this order at each token: repeats first ("στις 15 κάθε μήνα" is a day, not 15:00), times last. */
const MATCHERS: readonly Matcher[] = [
  repeatMatcher,
  afterMatcher,
  dateMatcher,
  relativeDayMatcher,
  weekdayMatcher,
  timeMatcher,
  periodMatcher,
];

/** Kinds that cannot go together: "in 20 minutes" already says when. */
const CONFLICTS: Record<PartType, readonly PartType[]> = {
  after: ['day', 'time', 'period', 'repeat'],
  day: ['after'],
  time: ['after'],
  period: ['after'],
  repeat: ['after'],
  unsupported: [],
};

export type Collected = { parts: Parts; ranges: TextRange[] };

/**
 * Reads the tokens left to right, taking at most one day, time, part of day, "in …" and repeat; a phrase of a
 * kind already taken stays in the title. Null when nothing was understood or a repeat cannot be represented.
 */
export const collectParts = (tokens: Token[], dayFirst: boolean): Collected | null => {
  const used = new Set<PartType>();
  const parts: Parts = {};
  const ranges: TextRange[] = [];
  const ctx: Context = { dayFirst, lastEnd: -1, lastHadDay: false };
  let i = 0;
  outer: while (i < tokens.length) {
    for (const matcher of MATCHERS) {
      for (const v of VOCABULARIES) {
        const m = matcher(tokens, i, v, ctx);
        if (!m) continue;
        if (m.parts.some((p) => p.type === 'unsupported')) return null;
        const fits = m.parts.every((p) => !used.has(p.type) && !CONFLICTS[p.type].some((c) => used.has(c)));
        if (!fits) continue;
        for (const p of m.parts) {
          used.add(p.type);
          if (p.type === 'day') parts.day = p.day;
          else if (p.type === 'time') parts.time = p.time;
          else if (p.type === 'period') parts.period = p.period;
          else if (p.type === 'after') parts.after = p.minutes;
          else if (p.type === 'repeat') parts.repeat = p.repeat;
        }
        ranges.push({ start: tokens[i].start, end: tokens[m.end - 1].end });
        ctx.lastEnd = m.end;
        ctx.lastHadDay = m.parts.some((p) => p.type === 'day');
        i = m.end;
        continue outer;
      }
    }
    i++;
  }
  return ranges.length > 0 ? { parts, ranges } : null;
};
