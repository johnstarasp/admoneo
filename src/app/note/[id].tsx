import { useLocalSearchParams } from 'expo-router';

import { NotePlaceholderContainer } from '@/features/notes/placeholder/NotePlaceholderContainer';

const NoteRoute = () => {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <NotePlaceholderContainer key={id} noteId={id} />;
};

export default NoteRoute;
