import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type Ref } from 'react';
import {
  AccessibilityInfo,
  ScrollView,
  StyleSheet,
  View,
  type HostInstance,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { Occurrence } from '@/domain/types';
import { askSkipOrDelete, confirmDelete, confirmStopRepeating } from '@/features/shared/delete-prompts';
import { haptics } from '@/features/shared/haptics';
import { outcomeLabel, snoozedLabel } from '@/features/shared/outcome';
import { useT } from '@/i18n';
import { formatDayHeader, formatTime } from '@/i18n/format';
import { useLocale } from '@/i18n/use-locale';
import { radii, space, useTheme } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import { useReminderDetailViewModel } from './use-reminder-detail-view-model';

function goBack(): void {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

function Label({ children }: { children: string }) {
  return (
    <Text variant="overline" color="textMuted" style={styles.label} accessibilityRole="header">
      {children}
    </Text>
  );
}

function ActionButton({
  label,
  onPress,
  tone,
  hint,
  ref,
}: {
  label: string;
  onPress: () => void;
  tone: 'primary' | 'plain' | 'destructive';
  hint?: string;
  ref?: Ref<HostInstance>;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityHint={hint}
      style={[styles.action, tone === 'primary' && { backgroundColor: colors.tint }]}>
      <Text
        variant="headline"
        color={tone === 'primary' ? 'onTint' : tone === 'destructive' ? 'overdue' : 'text'}
        style={styles.actionLabel}>
        {label}
      </Text>
    </Pressable>
  );
}

function HistoryRow({ occ, isLast }: { occ: Occurrence; isLast: boolean }) {
  const t = useT();
  const { lang, uses24h } = useLocale();
  const { colors } = useTheme();
  const outcome = outcomeLabel(occ, lang, uses24h, t);
  const snoozed = snoozedLabel(occ, t);
  const when = t('detail.dayAt', {
    day: formatDayHeader(occ.scheduledAt, lang),
    time: formatTime(occ.scheduledAt, lang, uses24h),
  });
  const text = [outcome, snoozed].filter(Boolean).join(' · ');
  return (
    <View
      accessible
      accessibilityLabel={`${when}, ${text}`}
      style={[styles.historyRow, !isLast && { borderBottomColor: colors.separator, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      <Text variant="body">{when}</Text>
      <Text variant="callout" color={occ.status === 'done' ? 'done' : 'textMuted'}>
        {text}
      </Text>
    </View>
  );
}

/**
 * Reminder detail: what, when, how it alerts, the pending occurrence and recent history.
 *
 * `focusOccurrenceId` (route `?focus=done&occurrence=<id>`, set when the app was opened from that
 * occurrence's alarm, spec §7.1): while it is the pending occurrence it shows near the top as a
 * highlighted card with a full-width Done, scrolled into view and given screen-reader focus;
 * otherwise (already done, skipped, ...) the screen is the normal detail.
 */
export function ReminderDetailScreen({
  reminderId,
  focusOccurrenceId,
}: {
  reminderId: string;
  focusOccurrenceId?: string;
}) {
  const vm = useReminderDetailViewModel(reminderId, goBack);
  const t = useT();
  const { lang, uses24h } = useLocale();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { isLarge } = useTextScale();
  const { reminder, pending, stopKeeps, onDone, onSkip, onStopRepeating, onDelete, onDeleteReminder } = vm;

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
    const nextWhen = stopKeeps
      ? t('detail.dayAt', { day: formatDayHeader(stopKeeps.fireAt, lang), time: formatTime(stopKeeps.fireAt, lang, uses24h) })
      : null;
    confirmStopRepeating(t, nextWhen, onStopRepeating);
  }, [stopKeeps, t, lang, uses24h, onStopRepeating]);
  const remove = useCallback(() => {
    if (!reminder) return;
    haptics.light();
    if (onDelete() === 'askSkipOrDelete') {
      askSkipOrDelete(reminder.title, t, { onSkip, onDelete: onDeleteReminder });
    } else {
      confirmDelete(reminder.title, t, onDeleteReminder);
    }
  }, [reminder, onDelete, onSkip, onDeleteReminder, t]);
  const edit = useCallback(() => {
    router.push({ pathname: '/reminder/[id]/edit', params: { id: reminderId } });
  }, [reminderId]);

  const fill = [styles.fill, { backgroundColor: colors.background }];
  if (!vm.isLoaded) return <View style={fill} />;

  if (!reminder) {
    return (
      <View style={[...fill, styles.notFound, { paddingBottom: insets.bottom + space.lg }]}>
        <View style={styles.notFoundBody}>
          <Text variant="title" accessibilityRole="header">
            {t('edit.notFoundTitle')}
          </Text>
          <Text variant="body" color="textMuted">
            {t('edit.notFoundBody')}
          </Text>
        </View>
        <ActionButton label={t('a11y.back')} onPress={goBack} tone="primary" />
      </View>
    );
  }

  const { isOverdue } = vm;
  const pendingWhen = pending
    ? t('detail.dayAt', { day: formatDayHeader(pending.fireAt, lang), time: formatTime(pending.fireAt, lang, uses24h) })
    : '';

  return (
    <ScrollView
      ref={scrollRef}
      style={fill}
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
        <View testID="detail-focus-done" onLayout={(e) => setFocusY(e.nativeEvent.layout.y)}>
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
              onPress={done}
              tone="primary"
            />
          </Card>
        </View>
      ) : null}

      <Card style={styles.facts}>
        <View style={styles.fact} accessible accessibilityLabel={`${t('detail.schedule')}: ${vm.scheduleLabel}`}>
          <Icon name={reminder.schedule.type === 'repeat' ? 'repeat' : 'clock'} size={18} color="textMuted" />
          <Text variant="body" style={styles.factText}>
            {vm.scheduleLabel}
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
        {vm.isStopped ? (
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
            <ActionButton label={t('actions.done')} onPress={done} tone="primary" />
          </Card>
        </>
      ) : null}

      <Label>{t('detail.recent')}</Label>
      {vm.recent.length === 0 ? (
        <Text variant="body" color="textMuted">
          {t('detail.noHistory')}
        </Text>
      ) : (
        <Card style={styles.history}>
          {vm.recent.map((o, i) => (
            <HistoryRow key={o.id} occ={o} isLast={i === vm.recent.length - 1} />
          ))}
        </Card>
      )}

      <View style={styles.actions}>
        <ActionButton label={t('actions.edit')} onPress={edit} tone="plain" />
        {vm.canStop ? <ActionButton label={t('actions.stopRepeating')} onPress={stop} tone="plain" /> : null}
        <ActionButton label={t('actions.delete')} onPress={remove} tone="destructive" />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: space.lg, gap: space.md },
  label: { marginTop: space.md },
  note: { marginTop: space.sm },
  facts: { gap: space.md },
  fact: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  factText: { flex: 1 },
  pending: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  pendingLarge: { flexDirection: 'column', alignItems: 'stretch' },
  pendingText: { flex: 1, gap: 2 },
  pendingTextLarge: { flex: 0 },
  focus: { borderWidth: 2, gap: space.md },
  history: { paddingVertical: space.xs },
  historyRow: { paddingVertical: space.md, gap: 2 },
  actions: { marginTop: space.lg, gap: space.sm },
  action: {
    minHeight: 48,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
  },
  actionLabel: { textAlign: 'center' }, // a label that wraps at large text stays centred
  notFound: { padding: space.lg, justifyContent: 'space-between' },
  notFoundBody: { flex: 1, justifyContent: 'center', gap: space.sm },
});
