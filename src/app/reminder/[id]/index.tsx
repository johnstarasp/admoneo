import { useLocalSearchParams } from 'expo-router';

import { ReminderDetailScreenContainer } from '@/features/detail/ReminderDetailScreenContainer';

const ReminderDetailRoute = () => {
  const { id, focus, occurrence, fromNoteId } = useLocalSearchParams<{
    id: string;
    focus?: string;
    occurrence?: string;
    fromNoteId?: string;
  }>();
  // Remount per id so a notification tap never shows another reminder's state.
  // `focus=done&occurrence=<id>`: opened from that occurrence's alarm, so its Done is ready first (spec §7.1).
  const focusOccurrenceId = focus === 'done' && occurrence ? occurrence : undefined;
  // `fromNoteId`: opened from that note's screen, so "From note" goes back to it (no second editor).
  return (
    <ReminderDetailScreenContainer
      key={id}
      reminderId={id}
      focusOccurrenceId={focusOccurrenceId}
      fromNoteId={fromNoteId}
    />
  );
};

export default ReminderDetailRoute;
