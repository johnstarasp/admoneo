import { addDays, startOfDay, type HomeItem } from '@/domain/home';

import type { HomeSection, HomeSectionKey } from './use-home-view-model';

export type HomeListHeaderKey = HomeSectionKey | 'nextUp';

export type HomeListItem =
  /** `ids`: the occurrences listed under it (a day's Select all). */
  | { type: 'header'; key: HomeListHeaderKey; ids: string[] }
  | { type: 'row'; item: HomeItem; showDay: boolean; isLast: boolean; isOverdue: boolean };

/**
 * Sections flattened for FlashList: a header item followed by its rows. Rows under Later, and overdue rows
 * from an earlier day (listed under Today), show their day: a bare "7:42 PM" would read as later today.
 * `isOverdue` is a boolean (not the clock) so memoized rows re-render only when it flips.
 */
export const flattenHome = (sections: HomeSection[], now: number, nextUp: HomeItem | null = null): HomeListItem[] => {
  const todayStart = startOfDay(now);
  const out: HomeListItem[] = [];
  // While selecting, Next up is a row like the others, under its own header.
  const all: { key: HomeListHeaderKey; items: HomeItem[] }[] = nextUp ? [{ key: 'nextUp', items: [nextUp] }, ...sections] : sections;
  for (const s of all) {
    out.push({ type: 'header', key: s.key, ids: s.items.map((i) => i.occurrence.id) });
    s.items.forEach((item, i) => {
      const showDay = s.key === 'later' || item.occurrence.fireAt < todayStart || (s.key === 'nextUp' && item.occurrence.fireAt >= addDays(todayStart, 1));
      const isOverdue = item.occurrence.status !== 'done' && item.occurrence.fireAt <= now;
      out.push({ type: 'row', item, showDay, isLast: i === s.items.length - 1, isOverdue });
    });
  }
  return out;
};

export const homeKeyOf = (i: HomeListItem) => (i.type === 'header' ? `header:${i.key}` : i.item.occurrence.id);
export const homeTypeOf = (i: HomeListItem) => i.type;
