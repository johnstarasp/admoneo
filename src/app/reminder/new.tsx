import { useLocalSearchParams } from 'expo-router';

import { EditReminderScreenContainer } from '@/features/edit/EditReminderScreenContainer';

const NewReminderRoute = () => {
  // Set by a note's Make reminder: the sheet opens prefilled from that note and links to it.
  const { noteId } = useLocalSearchParams<{ noteId?: string }>();
  return <EditReminderScreenContainer noteId={noteId} />;
};

export default NewReminderRoute;
