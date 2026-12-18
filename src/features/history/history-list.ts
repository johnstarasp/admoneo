import type { HomeItem } from '@/domain/home';

import type { HistoryDay } from './use-history-view-model';

export type HistoryListItem =
  | { type: 'header'; key: string; label: string; ids: string[] }
  | { type: 'row'; key: string; item: HomeItem; isFirst: boolean; isLast: boolean };

/** Days flattened for FlashList: a day header followed by its rows. */
export const flattenHistory = (days: HistoryDay[]): HistoryListItem[] => {
  const out: HistoryListItem[] = [];
  for (const d of days) {
    out.push({ type: 'header', key: `day:${d.dayStart}`, label: d.label, ids: d.items.map((i) => i.occurrence.id) });
    d.items.forEach((item, i) =>
      out.push({ type: 'row', key: item.occurrence.id, item, isFirst: i === 0, isLast: i === d.items.length - 1 }),
    );
  }
  return out;
};

export const historyKeyOf = (i: HistoryListItem) => i.key;
export const historyTypeOf = (i: HistoryListItem) => i.type;
