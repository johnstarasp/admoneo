import type { TFunction } from 'i18next';

import type { NotesFilter } from '@/domain/notes';

/** The Notes empty state: no notes at all, no search matches, or nothing under the chosen filter. */
export const emptyTexts = (
  hasNotes: boolean,
  filter: NotesFilter,
  searching: boolean,
  t: TFunction,
): { title: string; body: string | null } => {
  if (!hasNotes) return { title: t('notes.emptyTitle'), body: t('notes.emptyBody') };
  if (searching) return { title: t('notes.emptySearch'), body: t('notes.emptySearchBody') };
  if (filter.kind === 'archived') return { title: t('notes.emptyArchived'), body: null };
  return { title: t('notes.emptyFilter'), body: null };
};
