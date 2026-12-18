import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useLiveQuery } from '@/data/use-live-query';
import { useHiddenIds } from '@/features/shared/selection/undo-store';
import { buildHistory, type HistoryFilter } from '@/domain/history';
import type { HomeItem } from '@/domain/home';
import { useNow } from '@/hooks/use-now';
import { useT } from '@/i18n';
import { formatRelativeDay } from '@/i18n/format';
import { useLocale } from '@/i18n/use-locale';
import { analytics, type EventParams } from '@/services/analytics';
import { useServices } from '@/services/app-services';

export type HistoryDay = { dayStart: number; label: string; items: HomeItem[] };

export type HistoryViewModel = {
  filter: HistoryFilter;
  setFilter: (f: HistoryFilter) => void;
  query: string;
  setQuery: (q: string) => void;
  /** The user submitted the search (keyboard search button): counts it at once. */
  submitSearch: () => void;
  days: HistoryDay[];
  /** False until the first load resolves, so the empty state never flashes. */
  isLoaded: boolean;
  /** Loaded and nothing to show for the current filter / query. */
  isEmpty: boolean;
  /** The minute the list was built for (what counts as missed). */
  now: number;
};

/** A search counts once the query has been left unchanged this long (or is submitted). */
const SEARCH_IDLE_MS = 1000;

type SearchParams = EventParams['history_search'];

function lengthBucket(n: number): SearchParams['query_length_bucket'] {
  if (n <= 3) return '1-3';
  return n <= 10 ? '4-10' : '11+';
}

function countBucket(n: number): SearchParams['result_count_bucket'] {
  if (n === 0) return '0';
  return n <= 5 ? '1-5' : '6+';
}

export function useHistoryViewModel(): HistoryViewModel {
  const { service } = useServices();
  const t = useT();
  const { lang } = useLocale();
  const now = useNow(60_000);
  const [filter, setFilterState] = useState<HistoryFilter>('all');
  const [query, setQuery] = useState('');

  // Each load records when it ran: an entry finished since the minute clock's last tick (History is mounted at
  // launch) counts from then. Read here, not while rendering, where the React Compiler would cache it.
  const load = useCallback(async () => ({ items: await service.loadHistoryItems(), at: Date.now() }), [service]);
  const { data: loaded, error } = useLiveQuery(load);
  const data = loaded?.items;
  const loadedAt = loaded?.at ?? 0;
  // Rows a pending delete hides stay out until it commits (or comes back on Undo).
  const hidden = useHiddenIds();
  const shown = useMemo(
    () => (hidden.size === 0 ? (data ?? []) : (data ?? []).filter((i) => !hidden.has(i.occurrence.id))),
    [data, hidden],
  );

  const days = useMemo(
    () =>
      buildHistory(shown, filter, query, Math.max(now, loadedAt)).map((g) => ({
        dayStart: g.dayStart,
        label: formatRelativeDay(g.dayStart, now, lang, t),
        items: g.items,
      })),
    [shown, filter, query, now, loadedAt, lang, t],
  );

  const setFilter = useCallback(
    (f: HistoryFilter) => {
      if (f === filter) return;
      setFilterState(f);
      analytics.event('history_filter', { filter: f });
    },
    [filter],
  );

  // Search analytics: one event per completed search, with only its length and result count bucketed.
  const resultCount = useMemo(() => days.reduce((n, d) => n + d.items.length, 0), [days]);
  const latestCount = useRef(resultCount);
  useEffect(() => {
    latestCount.current = resultCount;
  }, [resultCount]);
  const lastSearch = useRef<string | null>(null);
  const logSearch = useCallback((q: string, count: number) => {
    const trimmed = q.trim();
    if (trimmed === '' || trimmed === lastSearch.current) return;
    lastSearch.current = trimmed;
    analytics.event('history_search', {
      query_length_bucket: lengthBucket(trimmed.length),
      result_count_bucket: countBucket(count),
    });
  }, []);
  useEffect(() => {
    if (query.trim() === '') {
      lastSearch.current = null; // cleared: the same text typed again is a new search
      return;
    }
    const timer = setTimeout(() => logSearch(query, latestCount.current), SEARCH_IDLE_MS);
    return () => clearTimeout(timer);
  }, [query, logSearch]);
  const submitSearch = useCallback(() => logSearch(query, resultCount), [logSearch, query, resultCount]);

  // A failed first load (already reported) shows the empty state rather than a blank screen.
  const isLoaded = data !== undefined || error !== null;
  return {
    filter,
    setFilter,
    query,
    setQuery,
    submitSearch,
    days,
    isLoaded,
    isEmpty: isLoaded && days.length === 0,
    now: Math.max(now, loadedAt),
  };
}
