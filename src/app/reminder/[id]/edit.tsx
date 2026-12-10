import { useLocalSearchParams } from 'expo-router';

import { EditReminderScreenContainer } from '@/features/edit/EditReminderScreenContainer';
import { PromptHost } from '@/features/shared/PromptHost';

const EditReminderRoute = () => {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Remount per id so the form never shows another reminder's values.
  return (
    <>
      <EditReminderScreenContainer key={id} reminderId={id} />
      {/* The sheet is its own iOS presentation: its prompts (Discard changes?) are drawn from inside it. */}
      <PromptHost />
    </>
  );
};

export default EditReminderRoute;
