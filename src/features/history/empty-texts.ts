import type { TFunction } from 'i18next';

import type { IllustrationKind } from '@/components/illustrations/types';
import type { HistoryFilter } from '@/domain/history';

/** The empty state's title, body and illustration for the current filter and search. */
export const emptyTexts = (
  filter: HistoryFilter,
  isSearching: boolean,
  t: TFunction,
): { title: string; body: string | null; illustration: IllustrationKind } => {
  const title = isSearching
    ? t('history.emptySearch')
    : filter === 'done'
      ? t('history.emptyDone')
      : filter === 'missed'
        ? t('history.emptyMissed')
        : t('history.emptyAll');
  const body = isSearching ? t('history.emptySearchBody') : filter === 'all' ? t('history.emptyAllBody') : null;
  const illustration: IllustrationKind = isSearching ? 'noResults' : 'noHistory';
  return { title, body, illustration };
};
