import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, View, type HostInstance, type ScrollViewInstance } from 'react-native';

import { askSkipOrDelete, confirmDelete, confirmStopRepeating } from '@/features/shared/delete-prompts';
import { haptics } from '@/features/shared/haptics';
import { showAlert } from '@/features/shared/prompts';
import { outcomeLabel, snoozedLabel } from '@/features/shared/outcome';
import { useT } from '@/i18n';
import { formatDayHeader, formatTime } from '@/i18n/format';
import { useLocale } from '@/i18n/use-locale';
import { space, useTheme } from '@/theme';

import { DetailNotFound } from './components/DetailNotFound';
import { editReminder, goBack, openNote } from './detail-navigation';
import { ReminderDetailScreen } from './ReminderDetailScreen';
import { styles } from './ReminderDetailScreen.styles';
import { useReminderDetailViewModel } from './use-reminder-detail-view-model';

type ReminderDetailScreenContainerProps = {
  reminderId: string;
  focusOccurrenceId?: string;
  /** The note whose screen opened this detail (route `?fromNoteId=`); "From note" goes back to it. */
  fromNoteId?: string;
};

/**
 * Reminder detail's behaviour: the view model, haptics and confirms around each action, and the
 * "opened from this alarm" focus.
 *
 * `focusOccurrenceId` (route `?focus=done&occurrence=<id>`, set when the app was opened from that
 * occurrence's alarm, spec §7.1): while it is the pending occurrence it shows near the top as a
 * highlighted card with a full-width Done, scrolled into view and given screen-reader focus;
 * otherwise (already done, skipped, ...) the screen is the normal detail.
 */
export const ReminderDetailScreenContainer = ({
  reminderId,
  focusOccurrenceId,
  fromNoteId: openedFromNoteId,
}: ReminderDetailScreenContainerProps) => {
  const vm = useReminderDetailViewModel(reminderId, goBack);
  const t = useT();
  const { lang, uses24h } = useLocale();
  const { colors } = useTheme();
  const { reminder, fromNote, pending, stopKeeps, onDone, onSkip, onStopRepeating, onDelete, onDeleteReminder } = vm;
  const dayAt = useCallback(
    (ms: number) => t('detail.dayAt', { day: formatDayHeader(ms, lang), time: formatTime(ms, lang, uses24h) }),
    [t, lang, uses24h],
  );

  const focused = focusOccurrenceId !== undefined && pending !== null && pending.id === focusOccurrenceId;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const focusDoneRef = useRef<HostInstance>(null);
  const [focusY, setFocusY] = useState<number | null>(null);
  useEffect(() => {
    if (!focused || focusY === null) return;
    scrollRef.current?.scrollTo({ y: Math.max(0, focusY - space.lg), animated: false });
    const node = focusDoneRef.current;
    if (node) AccessibilityInfo.sendAccessibilityEvent(node, 'focus');
  }, [focused, focusY]);

  const done = useCallback(() => {
    haptics.success();
    onDone();
  }, [onDone]);
  const stop = useCallback(() => {
    haptics.light();
    confirmStopRepeating(t, stopKeeps ? dayAt(stopKeeps.fireAt) : null, onStopRepeating);
  }, [stopKeeps, t, dayAt, onStopRepeating]);
  const remove = useCallback(() => {
    if (!reminder) return;
    haptics.light();
    if (onDelete() === 'askSkipOrDelete') {
      askSkipOrDelete(reminder.title, t, { onSkip, onDelete: onDeleteReminder });
    } else {
      confirmDelete(reminder.title, t, onDeleteReminder);
    }
  }, [reminder, onDelete, onSkip, onDeleteReminder, t]);
  const edit = useCallback(() => editReminder(reminderId), [reminderId]);
  const { isCountingDown, onStartCountdown, onStopCountdown } = vm;
  const toggleCountdown = useCallback(() => {
    haptics.light();
    if (isCountingDown) {
      onStopCountdown();
      return;
    }
    onStartCountdown().then((started) => {
      if (started) haptics.success();
      else showAlert(t('lockCountdown.offTitle'), t('lockCountdown.offMessage'), [{ text: t('lockCountdown.ok') }]);
    });
  }, [isCountingDown, onStartCountdown, onStopCountdown, t]);
  const fromNoteId = fromNote?.id ?? null;
  const openFromNote = useCallback(() => {
    if (fromNoteId) openNote(fromNoteId, openedFromNoteId);
  }, [fromNoteId, openedFromNoteId]);

  if (!vm.isLoaded) return <View style={[styles.fill, { backgroundColor: colors.background }]} />;
  if (!reminder) return <DetailNotFound onBack={goBack} />;

  const recent = vm.recent.map((occ) => ({
    id: occ.id,
    when: dayAt(occ.scheduledAt),
    text: [outcomeLabel(occ, lang, uses24h, t), snoozedLabel(occ, t)].filter(Boolean).join(' · '),
    isDone: occ.status === 'done',
  }));

  return (
    <ReminderDetailScreen
      reminder={reminder}
      fromNoteTitle={fromNote ? fromNote.title || t('notes.untitled') : null}
      onOpenNote={openFromNote}
      scheduleLabel={vm.scheduleLabel}
      pending={pending}
      pendingWhen={pending ? dayAt(pending.fireAt) : ''}
      focused={focused}
      isOverdue={vm.isOverdue}
      isStopped={vm.isStopped}
      canStop={vm.canStop}
      recent={recent}
      scrollRef={scrollRef}
      focusDoneRef={focusDoneRef}
      onFocusLayout={setFocusY}
      onDone={done}
      onEdit={edit}
      countdownLabel={
        vm.isCountingDown ? t('lockCountdown.stop') : vm.canCountdown ? t('lockCountdown.start') : null
      }
      onToggleCountdown={toggleCountdown}
      onStopRepeating={stop}
      onDelete={remove}
    />
  );
};
