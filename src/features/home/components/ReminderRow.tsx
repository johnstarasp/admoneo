import { memo, useCallback, useEffect, useRef } from 'react';
import { StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import ReanimatedSwipeable, {
  SwipeDirection,
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { HomeItem } from '@/domain/home';
import { useT } from '@/i18n';
import { formatDayHeader, formatTime } from '@/i18n/format';
import { useLocale } from '@/i18n/use-locale';
import { motion, radii, space, useTheme, type ColorRole } from '@/theme';

import { joinMeta, repeatMeta } from '../format';
import type { HomeActionSource } from '../use-home-view-model';

/** A row's Done / Snooze come from a swipe, or from the row itself (checkbox, accessibility actions). */
type RowSource = Extract<HomeActionSource, 'swipe' | 'row'>;

export type ReminderRowProps = {
  item: HomeItem;
  /** Already due and not done. A boolean (not the clock) so rows re-render only when it flips. */
  isOverdue: boolean;
  /** Prefix the time with the date (Later section). */
  showDay: boolean;
  isFirst: boolean;
  isLast: boolean;
  onPress: (item: HomeItem) => void;
  onDone: (occId: string, source: RowSource) => void;
  onSnooze: (occId: string, source: RowSource) => void;
  onDelete: (item: HomeItem) => void;
};

const CHECK = 26;
const CHIP = 30;
const ACTION_WIDTH = 84;

type Chip = { icon: IconName; color: ColorRole; bg: ColorRole };

function chipsFor(item: HomeItem): Chip[] {
  const chips: Chip[] = [];
  if (item.reminder.schedule.type === 'repeat') chips.push({ icon: 'repeat', color: 'repeat', bg: 'chipRepeatBg' });
  const mode = item.reminder.alertMode;
  if (mode === 'alarm' || mode === 'both') chips.push({ icon: 'alarm', color: 'alarm', bg: 'chipAlarmBg' });
  if (mode === 'notification' || mode === 'both') {
    chips.push({ icon: 'bell', color: 'notification', bg: 'chipNotificationBg' });
  }
  return chips;
}

function SwipeAction({
  icon,
  label,
  bg,
  onPress,
}: {
  icon: IconName;
  label: string;
  bg: ColorRole;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  const content = (
    <>
      <Icon name={icon} size={20} color="onTint" />
      <Text variant="caption" color="onTint" numberOfLines={1}>
        {label}
      </Text>
    </>
  );
  if (!onPress) {
    return <View style={[styles.action, { backgroundColor: colors[bg] }]}>{content}</View>;
  }
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} style={[styles.action, { backgroundColor: colors[bg] }]}>
      {content}
    </Pressable>
  );
}

/**
 * One grouped-list row: checkbox, title, meta and alert chips.
 * Swipe right = Done; swipe left reveals Snooze / Delete.
 */
export const ReminderRow = memo(function ReminderRow({
  item,
  isOverdue,
  showDay,
  isFirst,
  isLast,
  onPress,
  onDone,
  onSnooze,
  onDelete,
}: ReminderRowProps) {
  const t = useT();
  const { lang, uses24h } = useLocale();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const swipeRef = useRef<SwipeableMethods>(null);
  const scale = useSharedValue(1);
  const checkStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  const { reminder, occurrence } = item;
  const occId = occurrence.id;
  const isDone = occurrence.status === 'done';
  const canSnooze = !isDone && reminder.status === 'active';

  const time = formatTime(occurrence.fireAt, lang, uses24h);
  const when = showDay ? joinMeta([formatDayHeader(occurrence.fireAt, lang), time]) : time;
  const repeat = repeatMeta(reminder.schedule, t);
  const snoozed = !isDone && occurrence.snoozeCount > 0 ? t('edit.snoozedCount', { count: occurrence.snoozeCount }) : null;
  const tail = joinMeta([repeat, snoozed, isDone && t('home.done')]);

  const a11yLabel = [
    t('a11y.reminderRow', { title: reminder.title, when }),
    isOverdue && t('home.overdue'),
    repeat && t('a11y.repeats', { label: repeat }),
    snoozed,
    t('a11y.alertWith', { kind: t(`home.alertKind.${reminder.alertMode}`) }),
    isDone && t('a11y.completed'),
  ]
    .filter(Boolean)
    .join(', ');

  // FlashList recycles row components: never let an open swipe carry over to another occurrence.
  useEffect(() => {
    swipeRef.current?.reset();
  }, [occId]);

  const done = useCallback(
    (source: RowSource) => {
      if (isDone) return;
      if (!reduceMotion) {
        scale.set(withSequence(withTiming(1.25, { duration: motion.fast }), withSpring(1, motion.spring)));
      }
      onDone(occId, source);
    },
    [isDone, reduceMotion, scale, onDone, occId],
  );
  const doneFromRow = useCallback(() => done('row'), [done]);

  const snoozeFromSwipe = useCallback(() => {
    swipeRef.current?.close();
    onSnooze(occId, 'swipe');
  }, [onSnooze, occId]);

  const remove = useCallback(() => {
    swipeRef.current?.close();
    onDelete(item);
  }, [onDelete, item]);

  const onAccessibilityAction = (e: AccessibilityActionEvent) => {
    switch (e.nativeEvent.actionName) {
      case 'activate':
        onPress(item);
        break;
      case 'markDone':
        done('row');
        break;
      case 'snooze':
        if (canSnooze) onSnooze(occId, 'row');
        break;
      case 'delete':
        onDelete(item);
        break;
    }
  };

  const accessibilityActions = [
    { name: 'activate' },
    ...(isDone ? [] : [{ name: 'markDone', label: t('a11y.markDone') }]),
    ...(canSnooze ? [{ name: 'snooze', label: t('a11y.snoozeReminder') }] : []),
    { name: 'delete', label: t('a11y.deleteReminder') },
  ];

  const corners = {
    borderTopLeftRadius: isFirst ? radii.md : 0,
    borderTopRightRadius: isFirst ? radii.md : 0,
    borderBottomLeftRadius: isLast ? radii.md : 0,
    borderBottomRightRadius: isLast ? radii.md : 0,
  };

  return (
    <ReanimatedSwipeable
      ref={swipeRef}
      friction={1.6}
      leftThreshold={ACTION_WIDTH * 0.8}
      rightThreshold={ACTION_WIDTH * 0.6}
      overshootLeft={false}
      overshootRight={false}
      containerStyle={[styles.container, corners, { backgroundColor: colors.card }]}
      renderLeftActions={
        isDone ? undefined : () => <SwipeAction icon="check" label={t('actions.done')} bg="done" />
      }
      renderRightActions={() => (
        <View style={styles.actions}>
          {canSnooze ? <SwipeAction icon="snooze" label={t('actions.snooze')} bg="tint" onPress={snoozeFromSwipe} /> : null}
          <SwipeAction icon="trash" label={t('actions.delete')} bg="alarm" onPress={remove} />
        </View>
      )}
      onSwipeableWillOpen={(direction) => {
        if (direction !== SwipeDirection.RIGHT) return;
        swipeRef.current?.close();
        done('swipe');
      }}>
      <View style={[styles.row, { backgroundColor: colors.card }]}>
        <Pressable
          onPress={doneFromRow}
          disabled={isDone}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={styles.checkHit}>
          <Animated.View
            style={[
              styles.check,
              isDone
                ? { backgroundColor: colors.done, borderColor: colors.done }
                : { borderColor: isOverdue ? colors.alarm : colors.separator },
              checkStyle,
            ]}>
            {isDone ? <Icon name="check" size={14} color="onTint" /> : null}
          </Animated.View>
        </Pressable>
        <Pressable
          onPress={() => onPress(item)}
          accessibilityLabel={a11yLabel}
          accessibilityHint={t('a11y.openReminder')}
          accessibilityActions={accessibilityActions}
          onAccessibilityAction={onAccessibilityAction}
          style={[styles.main, !isLast && { borderBottomColor: colors.separator }, !isLast && styles.separator]}>
          <View style={[styles.text, isDone && styles.faded]}>
            <Text variant="body" numberOfLines={2} style={isDone && styles.struck}>
              {reminder.title}
            </Text>
            <Text variant="callout" color="textMuted" numberOfLines={1}>
              <Text variant="callout" color={isOverdue ? 'overdue' : 'textMuted'} style={styles.tabular}>
                {when}
              </Text>
              {tail ? ` · ${tail}` : null}
            </Text>
          </View>
          <View style={[styles.chips, isDone && styles.faded]} accessible={false}>
            {chipsFor(item).map((c) => (
              <View key={c.icon} style={[styles.chip, { backgroundColor: colors[c.bg] }]}>
                <Icon name={c.icon} size={15} color={c.color} />
              </View>
            ))}
          </View>
        </Pressable>
      </View>
    </ReanimatedSwipeable>
  );
});

const styles = StyleSheet.create({
  container: { overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'stretch', paddingLeft: space.sm },
  checkHit: { alignItems: 'center', justifyContent: 'center', width: 48 },
  check: {
    width: CHECK,
    height: CHECK,
    borderRadius: CHECK / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    paddingLeft: space.xs,
    paddingRight: space.lg,
    minHeight: 64,
  },
  separator: { borderBottomWidth: StyleSheet.hairlineWidth },
  text: { flex: 1, gap: 2 },
  faded: { opacity: 0.45 },
  struck: { textDecorationLine: 'line-through' },
  tabular: { fontVariant: ['tabular-nums'] },
  chips: { flexDirection: 'row', gap: space.xs + 2 },
  chip: { width: CHIP, height: CHIP, borderRadius: CHIP / 2, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row' },
  action: {
    width: ACTION_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
});
