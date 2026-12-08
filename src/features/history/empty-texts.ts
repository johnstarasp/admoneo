import type { HistoryFilter } from '@/domain/history';
import type { TFunction } from 'i18next';

/** The empty state's title and body for the current filter and search. */
export const emptyTexts = (filter: HistoryFilter, isSearching: boolean, t: TFunction) => {
  const title = isSearching
    ? t('history.emptySearch')
    : filter === 'done'
      ? t('history.emptyDone')
      : filter === 'missed'
        ? t('history.emptyMissed')
        : t('history.emptyAll');
  const body = isSearching ? t('history.emptySearchBody') : filter === 'all' ? t('history.emptyAllBody') : null;
  return { title, body };
};
