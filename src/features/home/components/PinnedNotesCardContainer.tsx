import { router } from 'expo-router';
import { useCallback, useMemo } from 'react';

import { useLiveQuery } from '@/data/use-live-query';
import { ALL_NOTES, arrangeNotes, displayTitle } from '@/domain/notes';
import { openNote } from '@/features/notes/notes-navigation';
import { useT } from '@/i18n';
import { useServices } from '@/services/app-services';
import { useTextScale } from '@/theme/useTextScale';

import { PINNED_NOTES_LIMIT, PINNED_NOTES_LIMIT_LARGE } from './constants';
import { PinnedNotesCard, type PinnedNoteItem } from './PinnedNotesCard';

const seeAllNotes = () => router.navigate('/notes');

type PinnedNotesCardContainerProps = {
  /** Another Home card (consent, sign-in) shows above: as few pins as at large text. */
  compact: boolean;
};

/** Loads the pinned notes (never archived ones) and shows the first few on Home; nothing when none is pinned. */
export const PinnedNotesCardContainer = ({ compact }: PinnedNotesCardContainerProps) => {
  const t = useT();
  const { notes: service } = useServices();
  const { isLarge } = useTextScale();
  const load = useCallback(
    async () => Promise.all([service.listNotes(), service.listCategories()]),
    [service],
  );
  const { data } = useLiveQuery(load);
  const limit = isLarge || compact ? PINNED_NOTES_LIMIT_LARGE : PINNED_NOTES_LIMIT;

  const pinned = useMemo((): PinnedNoteItem[] => {
    if (!data) return [];
    const [notes, categories] = data;
    const colors = new Map(categories.map((c) => [c.id, c.color]));
    const validCategoryIds = new Set(colors.keys());
    return arrangeNotes(notes, { sort: 'manual', filter: ALL_NOTES, query: '', validCategoryIds }).pinned.map(
      (note) => ({
        id: note.id,
        title: displayTitle(note) || t('notes.untitled'),
        color: (note.categoryId !== null ? colors.get(note.categoryId) : undefined) ?? 'grey',
      }),
    );
  }, [data, t]);

  if (pinned.length === 0) return null;
  return (
    <PinnedNotesCard
      notes={pinned.slice(0, limit)}
      showSeeAll={pinned.length > limit}
      onOpen={openNote}
      onSeeAll={seeAllNotes}
    />
  );
};
