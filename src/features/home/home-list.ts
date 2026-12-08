import { startOfDay, type HomeItem } from '@/domain/home';

import type { HomeSection, HomeSectionKey } from './use-home-view-model';

export type HomeListItem =
  | { type: 'header'; key: HomeSectionKey }
  | { type: 'row'; item: HomeItem; showDay: boolean; isLast: boolean; isOverdue: boolean };

/**
 * Sections flattened for FlashList: a header item followed by its rows. Rows under Later, and overdue rows
 * from an earlier day (listed under Today), show their day: a bare "7:42 PM" would read as later today.
 * `isOverdue` is a boolean (not the clock) so memoized rows re-render only when it flips.
 */
export const flattenHome = (sections: HomeSection[], now: number): HomeListItem[] => {
  const todayStart = startOfDay(now);
  const out: HomeListItem[] = [];
  for (const s of sections) {
    out.push({ type: 'header', key: s.key });
    s.items.forEach((item, i) => {
      const showDay = s.key === 'later' || item.occurrence.fireAt < todayStart;
      const isOverdue = item.occurrence.status !== 'done' && item.occurrence.fireAt <= now;
      out.push({ type: 'row', item, showDay, isLast: i === s.items.length - 1, isOverdue });
    });
  }
  return out;
};

export const homeKeyOf = (i: HomeListItem) => (i.type === 'header' ? `header:${i.key}` : i.item.occurrence.id);
export const homeTypeOf = (i: HomeListItem) => i.type;
