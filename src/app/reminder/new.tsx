import { useLocalSearchParams } from 'expo-router';

import { EditReminderScreenContainer } from '@/features/edit/EditReminderScreenContainer';
import { PromptHost } from '@/features/shared/PromptHost';

const NewReminderRoute = () => {
  // Set by a note's Make reminder: the sheet opens prefilled from that note and links to it.
  const { noteId } = useLocalSearchParams<{ noteId?: string }>();
  return (
    <>
      <EditReminderScreenContainer noteId={noteId} />
      {/* The sheet is its own iOS presentation: its prompts (Discard changes?) are drawn from inside it. */}
      <PromptHost />
    </>
  );
};

export default NewReminderRoute;
