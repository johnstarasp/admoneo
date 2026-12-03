import { router } from 'expo-router';
import { useCallback } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { Occurrence } from '@/domain/types';
import { askSkipOrDelete, confirmDelete } from '@/features/shared/delete-prompts';
import { haptics } from '@/features/shared/haptics';
import { useT } from '@/i18n';
import { formatDayHeader, formatTime } from '@/i18n/format';
import { useLocale } from '@/i18n/use-locale';
import { radii, space, useTheme } from '@/theme';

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
}: {
  label: string;
  onPress: () => void;
  tone: 'primary' | 'plain' | 'destructive';
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      style={[styles.action, tone === 'primary' && { backgroundColor: colors.tint }]}>
      <Text variant="headline" color={tone === 'primary' ? 'onTint' : tone === 'destructive' ? 'overdue' : 'text'}>
        {label}
      </Text>
    </Pressable>
  );
}

function HistoryRow({ occ, isLast }: { occ: Occurrence; isLast: boolean }) {
  const t = useT();
  const { lang, uses24h } = useLocale();
  const { colors } = useTheme();
  const outcome =
    occ.status === 'done'
      ? t('detail.doneAt', { time: formatTime(occ.completedAt ?? occ.fireAt, lang, uses24h) })
      : occ.status === 'skipped'
        ? t('detail.skipped')
        : t('detail.missed');
  const snoozed = occ.snoozeCount > 0 ? t('edit.snoozedCount', { count: occ.snoozeCount }) : null;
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

/** Reminder detail: what, when, how it alerts, the pending occurrence and recent history. */
export function ReminderDetailScreen({ reminderId }: { reminderId: string }) {
  const vm = useReminderDetailViewModel(reminderId, goBack);
  const t = useT();
  const { lang, uses24h } = useLocale();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { reminder, pending, onDone, onSkip, onStopRepeating, onDelete, onDeleteReminder } = vm;

  const done = useCallback(() => {
    haptics.success();
    onDone();
  }, [onDone]);
  const stop = useCallback(() => {
    haptics.light();
    onStopRepeating();
  }, [onStopRepeating]);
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

  return (
    <ScrollView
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

      {pending ? (
        <>
          <Label>{t('detail.upNext')}</Label>
          <Card style={styles.pending}>
            <View style={styles.pendingText}>
              <Text variant="headline" color={isOverdue ? 'overdue' : 'text'}>
                {t('detail.dayAt', {
                  day: formatDayHeader(pending.fireAt, lang),
                  time: formatTime(pending.fireAt, lang, uses24h),
                })}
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
  pendingText: { flex: 1, gap: 2 },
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
  notFound: { padding: space.lg, justifyContent: 'space-between' },
  notFoundBody: { flex: 1, justifyContent: 'center', gap: space.sm },
});
