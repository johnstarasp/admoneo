import { useLocalSearchParams } from 'expo-router';

import { NoteScreenContainer } from '@/features/notes/NoteScreenContainer';

const NoteRoute = () => {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <NoteScreenContainer key={id} noteId={id} />;
};

export default NoteRoute;
