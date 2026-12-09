import { useCallback } from 'react';

import { useLiveQuery } from '@/data/use-live-query';
import { displayTitle } from '@/domain/notes';
import { useT } from '@/i18n';
import { useServices } from '@/services/app-services';

import { NotePlaceholder } from './NotePlaceholder';

type NotePlaceholderContainerProps = { noteId: string };

/** Loads the note for the editor stand-in (Task 6 replaces both). */
export const NotePlaceholderContainer = ({ noteId }: NotePlaceholderContainerProps) => {
  const { notes } = useServices();
  const t = useT();
  const load = useCallback(async () => (await notes.listNotes()).find((n) => n.id === noteId) ?? null, [notes, noteId]);
  const { data } = useLiveQuery(load);
  return <NotePlaceholder title={(data ? displayTitle(data) : '') || t('notes.untitled')} />;
};
