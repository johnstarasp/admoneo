import { useLocalSearchParams } from 'expo-router';

import { ReminderDetailScreen } from '@/features/detail/ReminderDetailScreen';

export default function ReminderDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Remount per id so a notification tap never shows another reminder's state.
  return <ReminderDetailScreen key={id} reminderId={id} />;
}
