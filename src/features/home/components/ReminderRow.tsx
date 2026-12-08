import { memo, useCallback, useEffect, useRef, useState } from 'react';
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
import { scaledSize, useTextScale } from '@/theme/useTextScale';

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
  /** Last row of its section: no gap below the card. */
  isLast: boolean;
  onPress: (item: HomeItem) => void;
  onDone: (occId: string, source: RowSource) => void;
  onSnooze: (occId: string, source: RowSource) => void;
  onDelete: (item: HomeItem) => void;
};

const CHECK = 26;
const CHECK_ICON = 18;
const CHIP = 30;
const CHIP_ICON = 17;
/** The checkbox and badges grow with the text, but less than it: they cost the title width. */
const CHECK_SCALE_CAP = 1.5;
const CHIP_SCALE_CAP = 1.5;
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
      {/* Fixed-width action: a long (Greek) label shrinks a little at large text sizes instead of truncating. */}
      <Text variant="caption" color="onTint" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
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
 * One reminder card: checkbox, title, meta and alert badges.
 * Swipe right = Done; swipe left reveals Snooze / Delete.
 */
export const ReminderRow = memo(function ReminderRow({
  item,
  isOverdue,
  showDay,
  isLast,
  onPress,
  onDone,
  onSnooze,
  onDelete,
}: ReminderRowProps) {
  const t = useT();
  const { lang, uses24h } = useLocale();
  const { colors, shadows } = useTheme();
  const reduceMotion = useReducedMotion();
  const { fontScale, isEnlarged, isLarge } = useTextScale();
  const checkSize = scaledSize(CHECK, fontScale, CHECK_SCALE_CAP);
  const checkIcon = scaledSize(CHECK_ICON, fontScale, CHECK_SCALE_CAP);
  const chipSize = scaledSize(CHIP, fontScale, CHIP_SCALE_CAP);
  const chipIcon = scaledSize(CHIP_ICON, fontScale, CHIP_SCALE_CAP);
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

  const meta = (
    <Text
      variant="callout"
      color="textMuted"
      numberOfLines={isEnlarged ? undefined : showDay ? 2 : 1}
      style={isLarge && styles.metaLarge}>
      <Text variant="callout" color={isOverdue ? 'overdue' : 'textMuted'} style={styles.tabular}>
        {when}
      </Text>
      {tail ? ` · ${tail}` : null}
    </Text>
  );
  const chips = (
    <View testID="reminder-row-badges" style={[styles.chips, isDone && styles.faded]} accessible={false}>
      {chipsFor(item).map((c) => (
        <View
          key={c.icon}
          style={[
            styles.chip,
            { width: chipSize, height: chipSize, borderRadius: chipSize / 2, backgroundColor: colors[c.bg] },
          ]}>
          <Icon name={c.icon} size={chipIcon} color={c.color} fixedSize />
        </View>
      ))}
    </View>
  );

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

  /**
   * Snooze / Delete stay in the view tree behind a closed row. Hidden from VoiceOver / TalkBack (and UI
   * tests) until the swipe opens them, or they would act on the row in front instead: the row itself
   * already offers Done / Snooze / Delete as accessibility actions.
   */
  const [openFor, setOpenFor] = useState<string | null>(null);
  // Keyed by occurrence, so a recycled row never shows another occurrence's actions as open.
  const actionsOpen = openFor === occId;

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

  return (
    // The shadow lives on an outer card: the swipeable clips its actions to the rounded corners, and a
    // clipping view cannot cast an iOS shadow.
    <View style={[styles.card, { backgroundColor: colors.card }, shadows.card, !isLast && styles.gap]}>
      <ReanimatedSwipeable
        ref={swipeRef}
        friction={1.6}
        leftThreshold={ACTION_WIDTH * 0.8}
        rightThreshold={ACTION_WIDTH * 0.6}
        overshootLeft={false}
        overshootRight={false}
        containerStyle={[styles.container, { backgroundColor: colors.card }]}
        renderLeftActions={
          isDone ? undefined : () => <SwipeAction icon="check" label={t('actions.done')} bg="done" />
        }
        renderRightActions={() => (
          <View
            style={styles.actions}
            testID="reminder-row-actions"
            accessibilityElementsHidden={!actionsOpen}
            importantForAccessibility={actionsOpen ? 'auto' : 'no-hide-descendants'}>
            {canSnooze ? (
              <SwipeAction icon="snooze" label={t('actions.snooze')} bg="tint" onPress={snoozeFromSwipe} />
            ) : null}
            <SwipeAction icon="trash" label={t('actions.delete')} bg="alarm" onPress={remove} />
          </View>
        )}
        onSwipeableOpen={(direction) => setOpenFor(direction === SwipeDirection.LEFT ? occId : null)}
        onSwipeableClose={() => setOpenFor(null)}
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
            style={[styles.checkHit, isLarge && { width: checkSize + space.lg }]}>
            <Animated.View
              style={[
                styles.check,
                { width: checkSize, height: checkSize, borderRadius: checkSize / 2 },
                isDone
                  ? { backgroundColor: colors.done, borderColor: colors.done }
                  : { borderColor: isOverdue ? colors.alarm : colors.textMuted },
                checkStyle,
              ]}>
              {isDone ? <Icon name="check" size={checkIcon} color="onTint" fixedSize /> : null}
            </Animated.View>
          </Pressable>
          <Pressable
            onPress={() => onPress(item)}
            accessibilityLabel={a11yLabel}
            accessibilityHint={t('a11y.openReminder')}
            accessibilityActions={accessibilityActions}
            onAccessibilityAction={onAccessibilityAction}
            style={styles.main}>
            <View testID="reminder-row-text" style={styles.text}>
              {/* Done: muted + struck through. A muted colour, not opacity, so the text keeps its contrast. */}
              <Text
                variant="body"
                color={isDone ? 'textMuted' : 'text'}
                numberOfLines={isEnlarged ? 3 : 2}
                style={isDone && styles.struck}>
                {reminder.title}
              </Text>
              {isLarge ? (
                // Large text: the title gets the full width; time and badges share the line under it.
                <View style={styles.metaRowLarge}>
                  {meta}
                  {chips}
                </View>
              ) : (
                meta
              )}
            </View>
            {isLarge ? null : chips}
          </Pressable>
        </View>
      </ReanimatedSwipeable>
    </View>
  );
});

const styles = StyleSheet.create({
  card: { borderRadius: radii.md },
  gap: { marginBottom: space.sm },
  container: { overflow: 'hidden', borderRadius: radii.md },
  row: { flexDirection: 'row', alignItems: 'stretch', paddingLeft: space.sm },
  checkHit: { alignItems: 'center', justifyContent: 'center', width: 48 },
  check: {
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md + 2,
    paddingLeft: space.xs,
    paddingRight: space.lg,
    minHeight: 68,
  },
  text: { flex: 1, gap: 3 },
  metaRowLarge: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  metaLarge: { flex: 1 },
  // Decorative badges only; text never fades (see the title above).
  faded: { opacity: 0.45 },
  struck: { textDecorationLine: 'line-through' },
  tabular: { fontVariant: ['tabular-nums'] },
  chips: { flexDirection: 'row', gap: space.sm },
  chip: { alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row' },
  action: {
    width: ACTION_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
});
