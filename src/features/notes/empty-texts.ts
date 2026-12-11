import type { TFunction } from 'i18next';

import type { IllustrationKind } from '@/components/illustrations/types';
import type { NotesFilter } from '@/domain/notes';

/** The Notes empty state, with its illustration: no notes at all, no search matches, or nothing under the filter. */
export const emptyTexts = (
  hasNotes: boolean,
  filter: NotesFilter,
  searching: boolean,
  t: TFunction,
): { title: string; body: string | null; illustration: IllustrationKind } => {
  if (!hasNotes) return { title: t('notes.emptyTitle'), body: t('notes.emptyBody'), illustration: 'noNotes' };
  if (searching) return { title: t('notes.emptySearch'), body: t('notes.emptySearchBody'), illustration: 'noResults' };
  if (filter.archived) return { title: t('notes.emptyArchived'), body: null, illustration: 'noArchived' };
  return { title: t('notes.emptyFilter'), body: null, illustration: 'noNotes' };
};
