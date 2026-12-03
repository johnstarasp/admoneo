import { useLocalSearchParams } from 'expo-router';

import { ReminderDetailScreen } from '@/features/detail/ReminderDetailScreen';

export default function ReminderDetailRoute() {
  const { id, focus } = useLocalSearchParams<{ id: string; focus?: string }>();
  // Remount per id so a notification tap never shows another reminder's state.
  // `focus=done`: opened from a ringing alarm, so Done is ready first (spec §7.1).
  return <ReminderDetailScreen key={id} reminderId={id} focusDone={focus === 'done'} />;
}
