import { useCallback, useEffect, useMemo, useState } from 'react';

import { parseQuickAdd, type QuickParseResult } from '@/domain/quick-parse';
import { useT } from '@/i18n';
import { useLocale } from '@/i18n/use-locale';

import { QUICK_PARSE_DEBOUNCE_MS } from './constants';
import { quickParseLabels, quickParseSegments, type QuickParseSegment } from './quick-parse-label';

export type QuickParseChipModel = { summary: string; a11yLabel: string; segments: QuickParseSegment[] };

type UseQuickParseArgs = {
  /** The title as typed. */
  text: string;
  /** Minute clock the suggestion is resolved against. */
  now: number;
  /** The form has loaded: its title then is the baseline that shows no chip (an edited or prefilled title). */
  ready: boolean;
  /** Use: fill the fields from what was understood. */
  onUse: (result: QuickParseResult) => void;
};

/** The words a suggestion was read from: a dismissed suggestion stays hidden while they stay the same. */
const matchKey = (text: string, result: QuickParseResult): string =>
  result.matchedRanges.map((r) => text.slice(r.start, r.end).toLocaleLowerCase()).join('|');

/**
 * "Type it like you'd say it": reads a date, time and repeat in the title shortly after typing stops and offers
 * them as a chip. Nothing changes until Use; × hides the suggestion for those words.
 */
export const useQuickParse = ({ text, now, ready, onUse }: UseQuickParseArgs) => {
  const t = useT();
  const { lang, uses24h } = useLocale();
  const [debounced, setDebounced] = useState(text);
  const [baseline, setBaseline] = useState<string | null>(ready ? text : null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  if (ready && baseline === null) setBaseline(text);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(text), QUICK_PARSE_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [text]);

  const result = useMemo(
    () =>
      ready && baseline !== null && debounced !== baseline && debounced.trim() !== ''
        ? parseQuickAdd(debounced, { now, lang, uses24h })
        : null,
    [ready, baseline, debounced, now, lang, uses24h],
  );
  const visible = result !== null && matchKey(debounced, result) !== dismissed ? result : null;

  const chip = useMemo<QuickParseChipModel | null>(
    () =>
      visible
        ? {
            ...quickParseLabels(visible, now, lang, uses24h, t),
            segments: quickParseSegments(debounced, visible.matchedRanges),
          }
        : null,
    [visible, now, lang, uses24h, t, debounced],
  );

  const use = useCallback(() => {
    // Read the title as it is now, against the real clock: the chip may be a debounce or a minute behind.
    const fresh = parseQuickAdd(text, { now: Date.now(), lang, uses24h });
    if (!fresh) return;
    // The title is about to lose these words: hide the chip now rather than after the debounce.
    if (visible) setDismissed(matchKey(debounced, visible));
    onUse(fresh);
  }, [text, lang, uses24h, onUse, visible, debounced]);

  const dismiss = useCallback(() => {
    if (visible) setDismissed(matchKey(debounced, visible));
  }, [visible, debounced]);

  return { chip, use, dismiss };
};
