import { useLocalSearchParams } from 'expo-router';

import { EditReminderScreenContainer } from '@/features/edit/EditReminderScreenContainer';
import { PromptHost } from '@/features/shared/PromptHost';

const NewReminderRoute = () => {
  // Set by a note's Make reminder: the sheet opens prefilled from that note and links to it.
  // `text`: what was said to Siri, when the app could not save it at once.
  const { noteId, text } = useLocalSearchParams<{ noteId?: string; text?: string }>();
  return (
    <>
      <EditReminderScreenContainer noteId={noteId} initialText={text} />
      {/* The sheet is its own iOS presentation: its prompts (Discard changes?) are drawn from inside it. */}
      <PromptHost />
    </>
  );
};

export default NewReminderRoute;
