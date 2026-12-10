import { resolve } from './resolver';
import { collectParts } from './rules';
import { tokenize } from './tokenizer';
import type { QuickParseOptions, QuickParseResult, TextRange } from './types';

export type { QuickParseLanguage, QuickParseOptions, QuickParseResult, QuickRepeat, TextRange } from './types';

/** Only spaces and punctuation between two understood phrases: they read as one ("tomorrow, at 6"). */
const JOINABLE = /^[\s,;:.\-–—]*$/;
const EDGE_PUNCTUATION = /^[\s,;:.\-–—·@]+|[\s,;:\-–—·@]+$/g;

const mergeRanges = (text: string, ranges: TextRange[]): TextRange[] => {
  const out: TextRange[] = [];
  for (const r of [...ranges].sort((a, b) => a.start - b.start)) {
    const last = out[out.length - 1];
    if (last && JOINABLE.test(text.slice(last.end, r.start))) last.end = Math.max(last.end, r.end);
    else out.push({ ...r });
  }
  return out;
};

/** The text without the understood words, its spacing and leftover separators tidied. */
const titleWithout = (text: string, ranges: TextRange[]): string => {
  let kept = '';
  let from = 0;
  for (const r of ranges) {
    kept += `${text.slice(from, r.start)} `;
    from = r.end;
  }
  kept += text.slice(from);
  return kept
    .replace(/([,;])(\s*[,;])+/g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,;])/g, '$1')
    .replace(EDGE_PUNCTUATION, '');
};

/**
 * Reads a date, time and repeat typed into a reminder's title, in English or Greek ("Call mom tomorrow at 6",
 * "Πλήρωσε ρεύμα κάθε μήνα στις 5"), resolved against `now`. Null when nothing (or nothing the app can
 * represent) was understood. Pure: `now` is an input, never `Date.now()`.
 */
export const parseQuickAdd = (text: string, options: QuickParseOptions): QuickParseResult | null => {
  const dayFirst = !(options.lang === 'en' && !options.uses24h);
  const collected = collectParts(tokenize(text), dayFirst);
  if (!collected) return null;
  const resolved = resolve(collected.parts, options.now);
  if (!resolved) return null;
  const matchedRanges = mergeRanges(text, collected.ranges);
  const at = new Date(resolved.at);
  return {
    title: titleWithout(text, matchedRanges),
    at: resolved.at,
    date: { year: at.getFullYear(), month: at.getMonth() + 1, day: at.getDate() },
    time: { hour: at.getHours(), minute: at.getMinutes() },
    ...(resolved.repeat ? { repeat: resolved.repeat } : {}),
    matchedRanges,
  };
};
