import type { RefObject } from 'react';
import { ScrollView, View, type HostInstance, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import type { Occurrence, Reminder } from '@/domain/types';
import { useT } from '@/i18n';
import { space, useTheme, NO_SCROLL_BARS } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import { ActionButton } from './components/ActionButton';
import { DetailHistoryRow, type DetailHistoryRowData } from './components/DetailHistoryRow';
import { FromNoteRow } from './components/FromNoteRow';
import { Label } from './components/Label';
import { styles } from './ReminderDetailScreen.styles';

type ReminderDetailScreenProps = {
  reminder: Reminder;
  /** The title of the note this reminder was made from; null hides the row. */
  fromNoteTitle: string | null;
  onOpenNote: () => void;
  scheduleLabel: string;
  pending: Occurrence | null;
  /** The pending occurrence's day and time. */
  pendingWhen: string;
  /** Opened from the pending occurrence's alarm: its Done comes first. */
  focused: boolean;
  isOverdue: boolean;
  isStopped: boolean;
  canStop: boolean;
  recent: DetailHistoryRowData[];
  scrollRef: RefObject<ScrollViewInstance | null>;
  focusDoneRef: RefObject<HostInstance | null>;
  onFocusLayout: (y: number) => void;
  onDone: () => void;
  onEdit: () => void;
  /** "Countdown on Lock Screen" / "Stop countdown"; null hides the action. */
  countdownLabel: string | null;
  onToggleCountdown: () => void;
  onStopRepeating: () => void;
  onDelete: () => void;
};

/** Reminder detail: what, when, how it alerts, the pending occurrence and recent history. */
export const ReminderDetailScreen = ({
  reminder,
  fromNoteTitle,
  onOpenNote,
  scheduleLabel,
  pending,
  pendingWhen,
  focused,
  isOverdue,
  isStopped,
  canStop,
  recent,
  scrollRef,
  focusDoneRef,
  onFocusLayout,
  onDone,
  onEdit,
  countdownLabel,
  onToggleCountdown,
  onStopRepeating,
  onDelete,
}: ReminderDetailScreenProps) => {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { isLarge } = useTextScale();

  return (
    <ScrollView {...NO_SCROLL_BARS}
      ref={scrollRef}
      style={[styles.fill, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}>
      <Card>
        <Text variant="title" accessibilityRole="header">
          {reminder.title}
        </Text>
        {reminder.note ? (
          <Text variant="body" color="textMuted" style={styles.note}>
            {reminder.note}
          </Text>
        ) : null}
      </Card>

      {focused && pending ? (
        <View testID="detail-focus-done" onLayout={(e) => onFocusLayout(e.nativeEvent.layout.y)}>
          <Card style={[styles.focus, { borderColor: colors.tint }]}>
            <View style={styles.pendingText}>
              <View style={styles.fact}>
                <Icon name="alarm" size={18} color="alarm" />
                <Text variant="overline" color="textMuted">
                  {t('detail.fromAlarm')}
                </Text>
              </View>
              <Text variant="headline" color="text">
                {pendingWhen}
              </Text>
            </View>
            <ActionButton
              ref={focusDoneRef}
              label={t('actions.done')}
              hint={t('detail.fromAlarmDoneHint')}
              onPress={onDone}
              tone="primary"
            />
          </Card>
        </View>
      ) : null}

      <Card style={styles.facts}>
        <View style={styles.fact} accessible accessibilityLabel={`${t('detail.schedule')}: ${scheduleLabel}`}>
          <Icon name={reminder.schedule.type === 'repeat' ? 'repeat' : 'clock'} size={18} color="textMuted" />
          <Text variant="body" style={styles.factText}>
            {scheduleLabel}
          </Text>
        </View>
        <View
          style={styles.fact}
          accessible
          accessibilityLabel={`${t('detail.alert')}: ${t(`home.alertKind.${reminder.alertMode}`)}`}>
          <Icon name={reminder.alertMode === 'notification' ? 'bell' : 'alarm'} size={18} color="textMuted" />
          <Text variant="body" style={styles.factText}>
            {t(`home.alertKind.${reminder.alertMode}`)}
          </Text>
        </View>
        {fromNoteTitle !== null ? <FromNoteRow title={fromNoteTitle} onPress={onOpenNote} /> : null}
        {isStopped ? (
          <View style={styles.fact} accessible accessibilityLabel={`${t('detail.stopped')}. ${t('detail.stoppedHint')}`}>
            <Icon name="repeat" size={18} color="textMuted" />
            <Text variant="body" color="textMuted" style={styles.factText}>
              {t('detail.stopped')}
            </Text>
          </View>
        ) : null}
      </Card>

      {pending && !focused ? (
        <>
          <Label>{t('detail.upNext')}</Label>
          {/* Large text: the date gets the full width and Done sits under it. */}
          <Card style={[styles.pending, isLarge && styles.pendingLarge]}>
            <View style={[styles.pendingText, isLarge && styles.pendingTextLarge]}>
              <Text variant="headline" color={isOverdue ? 'overdue' : 'text'}>
                {pendingWhen}
              </Text>
              {isOverdue ? (
                <Text variant="callout" color="overdue">
                  {t('detail.overdue')}
                </Text>
              ) : null}
              {pending.snoozeCount > 0 ? (
                <Text variant="callout" color="textMuted">
                  {t('edit.snoozedCount', { count: pending.snoozeCount })}
                </Text>
              ) : null}
            </View>
            <ActionButton label={t('actions.done')} onPress={onDone} tone="primary" />
          </Card>
        </>
      ) : null}

      <Label>{t('detail.recent')}</Label>
      {recent.length === 0 ? (
        <Text variant="body" color="textMuted">
          {t('detail.noHistory')}
        </Text>
      ) : (
        <Card style={styles.history}>
          {recent.map((row, i) => (
            <DetailHistoryRow key={row.id} row={row} isLast={i === recent.length - 1} />
          ))}
        </Card>
      )}

      <View style={styles.actions}>
        {countdownLabel !== null ? (
          <ActionButton label={countdownLabel} onPress={onToggleCountdown} tone="plain" testID="detail-countdown" />
        ) : null}
        <ActionButton label={t('actions.edit')} onPress={onEdit} tone="plain" />
        {canStop ? <ActionButton label={t('actions.stopRepeating')} onPress={onStopRepeating} tone="plain" /> : null}
        <ActionButton label={t('actions.delete')} onPress={onDelete} tone="destructive" />
      </View>
    </ScrollView>
  );
};
