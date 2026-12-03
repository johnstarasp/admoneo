import { useCallback, useMemo, useState } from 'react';

import { useLiveQuery } from '@/data/use-live-query';
import { buildHistory, type HistoryFilter } from '@/domain/history';
import type { HomeItem } from '@/domain/home';
import { useNow } from '@/hooks/use-now';
import { useT } from '@/i18n';
import { formatRelativeDay } from '@/i18n/format';
import { useLocale } from '@/i18n/use-locale';
import { useServices } from '@/services/app-services';

export type HistoryDay = { dayStart: number; label: string; items: HomeItem[] };

export type HistoryViewModel = {
  filter: HistoryFilter;
  setFilter: (f: HistoryFilter) => void;
  query: string;
  setQuery: (q: string) => void;
  days: HistoryDay[];
  /** False until the first load resolves, so the empty state never flashes. */
  isLoaded: boolean;
  /** Loaded and nothing to show for the current filter / query. */
  isEmpty: boolean;
};

export function useHistoryViewModel(): HistoryViewModel {
  const { service } = useServices();
  const t = useT();
  const { lang } = useLocale();
  const now = useNow(60_000);
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [query, setQuery] = useState('');

  const load = useCallback(() => service.loadHistoryItems(), [service]);
  const { data, error } = useLiveQuery(load);

  const days = useMemo(
    () =>
      buildHistory(data ?? [], filter, query, now).map((g) => ({
        dayStart: g.dayStart,
        label: formatRelativeDay(g.dayStart, now, lang, t),
        items: g.items,
      })),
    [data, filter, query, now, lang, t],
  );

  // A failed first load (already reported) shows the empty state rather than a blank screen.
  const isLoaded = data !== undefined || error !== null;
  return { filter, setFilter, query, setQuery, days, isLoaded, isEmpty: isLoaded && days.length === 0 };
}
