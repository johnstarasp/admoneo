import type { TFunction } from 'i18next';

import type { IconName, IconSpec } from '@/components/icons';
import { categoryDisplayName, isAllNotes, type CategoryColor, type NoteCategory, type NotesFilter } from '@/domain/notes';

import { categoryIconSpec, FILTER_LABEL_NAMES_MAX } from './constants';

export type FilterLabel = { text: string; icon?: IconName | IconSpec; color?: CategoryColor };

/** What the filter button says: "All notes", the one filter, "Groceries, Work", or "3 filters". */
export const filterLabel = (filter: NotesFilter, categories: NoteCategory[], t: TFunction): FilterLabel => {
  if (isAllNotes(filter)) return { text: t('notes.filterAll') };
  const ticked = categories.filter((c) => filter.categoryIds.includes(c.id));
  const names = [
    ...ticked.map((c) => categoryDisplayName(c, t)),
    ...(filter.noCategory ? [t('notes.filterNone')] : []),
    ...(filter.archived ? [t('notes.filterArchived')] : []),
  ];
  if (names.length === 1 && ticked.length === 1) {
    return { text: names[0], icon: categoryIconSpec(ticked[0].icon), color: ticked[0].color };
  }
  if (names.length === 1 && filter.archived) return { text: names[0], icon: 'archive' };
  if (names.length <= FILTER_LABEL_NAMES_MAX) return { text: names.join(', ') };
  return { text: t('notes.filter.count', { count: names.length }) };
};
