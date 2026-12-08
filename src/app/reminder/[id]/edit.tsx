import { useLocalSearchParams } from 'expo-router';

import { EditReminderScreenContainer } from '@/features/edit/EditReminderScreenContainer';

const EditReminderRoute = () => {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Remount per id so the form never shows another reminder's values.
  return <EditReminderScreenContainer key={id} reminderId={id} />;
};

export default EditReminderRoute;
