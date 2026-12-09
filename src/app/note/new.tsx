import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';

import { NoteScreenContainer } from '@/features/notes/NoteScreenContainer';
import type { NoteSource } from '@/features/notes/use-note-view-model';

/** A new note, stored only when Save is pressed. A static route, so it wins over `note/[id]`. */
const NewNoteRoute = () => {
  const { categoryId } = useLocalSearchParams<{ categoryId?: string }>();
  const source = useMemo<NoteSource>(() => ({ mode: 'new', categoryId: categoryId || null }), [categoryId]);
  return <NoteScreenContainer source={source} />;
};

export default NewNoteRoute;
