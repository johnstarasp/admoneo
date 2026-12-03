import { useLocalSearchParams } from 'expo-router';

import { EditReminderScreen } from '@/features/edit/EditReminderScreen';

export default function EditReminderRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Remount per id so the form never shows another reminder's values.
  return <EditReminderScreen key={id} reminderId={id} />;
}
