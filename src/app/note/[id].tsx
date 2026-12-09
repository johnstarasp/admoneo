import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';

import { NoteScreenContainer } from '@/features/notes/NoteScreenContainer';
import type { NoteSource } from '@/features/notes/use-note-view-model';

const NoteRoute = () => {
  const { id } = useLocalSearchParams<{ id: string }>();
  const source = useMemo<NoteSource>(() => ({ mode: 'existing', id }), [id]);
  return <NoteScreenContainer key={id} source={source} />;
};

export default NoteRoute;
