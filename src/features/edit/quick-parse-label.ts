import type { TFunction } from 'i18next';

import type { QuickParseResult, QuickRepeat, TextRange } from '@/domain/quick-parse';
import type { Language } from '@/i18n';
import { formatDayHeader, formatTime, formatWeekday } from '@/i18n/format';

export type QuickParseSegment = { text: string; matched: boolean };

const startOfDay = (ts: number): number => {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

const repeatLabel = (repeat: QuickRepeat, at: number, lang: Language, t: TFunction): string => {
  switch (repeat.kind) {
    case 'daily':
      return t('edit.quickParse.daily');
    case 'weekdays':
      return t('edit.quickParse.weekdays');
    case 'weekly':
      return t('edit.quickParse.weekly', { days: repeat.days.map((d) => formatWeekday(d, lang, 'short')).join(', ') });
    case 'monthly':
      return t('edit.quickParse.monthly', { day: new Date(at).getDate() });
    case 'everyNDays':
      return t('edit.quickParse.everyNDays', { count: repeat.interval });
  }
};

/** "Tomorrow", "Fri, Dec 11", or the repeat ("Every month · day 5"). */
const whenLabel = (result: QuickParseResult, now: number, lang: Language, t: TFunction): string => {
  if (result.repeat) return repeatLabel(result.repeat, result.at, lang, t);
  const days = Math.round((startOfDay(result.at) - startOfDay(now)) / 86_400_000);
  if (days === 0) return t('edit.quickParse.today');
  if (days === 1) return t('edit.quickParse.tomorrow');
  return formatDayHeader(result.at, lang);
};

/**
 * What the chip says: "Tomorrow · 18:00" and, for assistive tech, "Understood: Tomorrow at 18:00. Double-tap to use."
 */
export const quickParseLabels = (
  result: QuickParseResult,
  now: number,
  lang: Language,
  uses24h: boolean,
  t: TFunction,
): { summary: string; a11yLabel: string } => {
  const day = whenLabel(result, now, lang, t);
  const time = formatTime(result.at, lang, uses24h);
  const spoken = t('edit.quickParse.spoken', { day: day.replace(/ · /g, ', '), time });
  return { summary: `${day} · ${time}`, a11yLabel: t('edit.quickParse.a11y', { summary: spoken }) };
};

/** The typed text cut into plain and understood pieces, for highlighting. */
export const quickParseSegments = (text: string, ranges: TextRange[]): QuickParseSegment[] => {
  const out: QuickParseSegment[] = [];
  let from = 0;
  for (const r of ranges) {
    if (r.start > from) out.push({ text: text.slice(from, r.start), matched: false });
    out.push({ text: text.slice(r.start, r.end), matched: true });
    from = r.end;
  }
  if (from < text.length) out.push({ text: text.slice(from), matched: false });
  return out;
};
