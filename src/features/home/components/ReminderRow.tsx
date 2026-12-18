import type { RefObject } from 'react';
import {
  View,
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import ReanimatedSwipeable, {
  type SwipeDirection,
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';

import { AnimatedCheck } from '@/components/delight/AnimatedCheck';
import type { useCheckDraw } from '@/components/delight/use-check-draw';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { SelectionCheckbox } from '@/features/shared/selection/SelectionCheckbox';
import { useT } from '@/i18n';
import { space, useTheme } from '@/theme';
import { scaledSize, useTextScale } from '@/theme/useTextScale';

import { ACTION_WIDTH, CHECK, CHECK_ICON, CHECK_SCALE_CAP, CHIP, CHIP_ICON, CHIP_SCALE_CAP } from './constants';
import { styles } from './ReminderRow.styles';
import type { RowChip } from './row-chips';
import { SwipeAction } from './SwipeAction';

type AnimatedViewStyle = StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;

type ReminderRowProps = {
  title: string;
  /** The time, or day + time in the Later section. */
  when: string;
  /** Repeat, snooze count and "Done", joined; empty for none. */
  tail: string;
  chips: RowChip[];
  isDone: boolean;
  isOverdue: boolean;
  showDay: boolean;
  isLast: boolean;
  canSnooze: boolean;
  /** The swipe-left actions are open (only then are they visible to assistive tech). */
  actionsOpen: boolean;
  a11yLabel: string;
  accessibilityActions: AccessibilityActionInfo[];
  onAccessibilityAction: (e: AccessibilityActionEvent) => void;
  swipeRef: RefObject<SwipeableMethods | null>;
  /** The circle's tap pop. */
  checkStyle: AnimatedViewStyle;
  /** A Done is being drawn: the circle fills and the check draws itself (then the data changes). */
  checking: boolean;
  checkProps: ReturnType<typeof useCheckDraw>['checkProps'];
  fillStyle: AnimatedViewStyle;
  /** The card fades and shrinks a little as it leaves, and fades back in at its new place. */
  rowStyle: AnimatedViewStyle;
  onOpen: () => void;
  onCheck: () => void;
  onSnooze: () => void;
  onDelete: () => void;
  onSwipeOpen: (direction: SwipeDirection) => void;
  onSwipeClose: () => void;
  onSwipeWillOpen: (direction: SwipeDirection) => void;
  /** Selection mode: no swipes, a checkbox instead of the Done circle, and a tap (onOpen) toggles. */
  selecting: boolean;
  selected: boolean;
  onLongPress: () => void;
};

/** One reminder card: checkbox, title, meta and alert badges, inside a swipeable. */
export const ReminderRow = ({
  title,
  when,
  tail,
  chips,
  isDone,
  isOverdue,
  showDay,
  isLast,
  canSnooze,
  actionsOpen,
  a11yLabel,
  accessibilityActions,
  onAccessibilityAction,
  swipeRef,
  checkStyle,
  checking,
  checkProps,
  fillStyle,
  rowStyle,
  onOpen,
  onCheck,
  onSnooze,
  onDelete,
  onSwipeOpen,
  onSwipeClose,
  onSwipeWillOpen,
  selecting,
  selected,
  onLongPress,
}: ReminderRowProps) => {
  const t = useT();
  const { colors, shadows } = useTheme();
  const { fontScale, isEnlarged, isLarge } = useTextScale();
  const checkSize = scaledSize(CHECK, fontScale, CHECK_SCALE_CAP);
  const checkIcon = scaledSize(CHECK_ICON, fontScale, CHECK_SCALE_CAP);
  const chipSize = scaledSize(CHIP, fontScale, CHIP_SCALE_CAP);
  const chipIcon = scaledSize(CHIP_ICON, fontScale, CHIP_SCALE_CAP);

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
  const badges = (
    <View testID="reminder-row-badges" style={[styles.chips, isDone && styles.faded]} accessible={false}>
      {chips.map((c) => (
        <View
          key={c.icon}
          style={[
            styles.chip,
            {
              width: chipSize,
              height: chipSize,
              borderRadius: chipSize / 2,
              backgroundColor: colors[c.bg],
            },
          ]}>
          <Icon name={c.icon} size={chipIcon} color={c.color} fixedSize />
        </View>
      ))}
    </View>
  );

  return (
    // The shadow lives on an outer card: the swipeable clips its actions to the rounded corners, and a
    // clipping view cannot cast an iOS shadow.
    <Animated.View style={[styles.card, { backgroundColor: colors.card }, shadows.card, !isLast && styles.gap, rowStyle]}>
      <ReanimatedSwipeable
        ref={swipeRef}
        enabled={!selecting}
        friction={1.6}
        leftThreshold={ACTION_WIDTH * 0.8}
        rightThreshold={ACTION_WIDTH * 0.6}
        overshootLeft={false}
        overshootRight={false}
        containerStyle={[styles.container, { backgroundColor: colors.card }]}
        renderLeftActions={
          isDone || selecting ? undefined : () => <SwipeAction icon="check" label={t('actions.done')} bg="done" />
        }
        renderRightActions={selecting ? undefined : () => (
          <View
            style={styles.actions}
            testID="reminder-row-actions"
            accessibilityElementsHidden={!actionsOpen}
            importantForAccessibility={actionsOpen ? 'auto' : 'no-hide-descendants'}>
            {/* Android UI tests see the closed rows' actions too (TalkBack does not): only the open ones get an id. */}
            {canSnooze ? (
              <SwipeAction
                icon="snooze"
                label={t('actions.snooze')}
                bg="tint"
                onPress={onSnooze}
                testID={actionsOpen ? 'reminder-row-snooze-open' : undefined}
              />
            ) : null}
            <SwipeAction
              icon="trash"
              label={t('actions.delete')}
              bg="alarm"
              onPress={onDelete}
              testID={actionsOpen ? 'reminder-row-delete-open' : undefined}
            />
          </View>
        )}
        onSwipeableOpen={onSwipeOpen}
        onSwipeableClose={onSwipeClose}
        onSwipeableWillOpen={onSwipeWillOpen}>
        <View style={[styles.row, { backgroundColor: colors.card }]}>
          {selecting ? (
            <Pressable
              onPress={onOpen}
              accessible={false}
              importantForAccessibility="no-hide-descendants"
              style={[styles.checkHit, isLarge && { width: checkSize + space.lg }]}>
              <SelectionCheckbox checked={selected} />
            </Pressable>
          ) : (
          <Pressable
            onPress={onCheck}
            disabled={isDone}
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            style={[styles.checkHit, isLarge && { width: checkSize + space.lg }]}>
            <Animated.View
              style={[
                styles.check,
                {
                  width: checkSize,
                  height: checkSize,
                  borderRadius: checkSize / 2,
                },
                isDone
                  ? { backgroundColor: colors.done, borderColor: colors.done }
                  : {
                      borderColor: isOverdue ? colors.alarm : colors.textMuted,
                    },
                checkStyle,
              ]}>
              {isDone ? <Icon name="check" size={checkIcon} color="onTint" fixedSize /> : null}
              {!isDone && checking ? (
                <Animated.View
                  testID="reminder-row-check-fill"
                  style={[styles.checkFill, { borderRadius: checkSize / 2, backgroundColor: colors.done }, fillStyle]}
                />
              ) : null}
              {!isDone && checking ? (
                <AnimatedCheck size={checkIcon} color={colors.onTint} checkProps={checkProps} testID="reminder-row-check-draw" />
              ) : null}
            </Animated.View>
          </Pressable>
          )}
          <Pressable
            onPress={onOpen}
            onLongPress={onLongPress}
            accessibilityLabel={a11yLabel}
            accessibilityRole={selecting ? 'checkbox' : 'button'}
            accessibilityState={selecting ? { checked: selected } : undefined}
            accessibilityHint={selecting ? undefined : t('a11y.openReminder')}
            accessibilityActions={selecting ? undefined : accessibilityActions}
            onAccessibilityAction={selecting ? undefined : onAccessibilityAction}
            style={styles.main}>
            <View testID="reminder-row-text" style={styles.text}>
              {/* Done: muted + struck through. A muted colour, not opacity, so the text keeps its contrast. */}
              <Text
                variant="body"
                color={isDone ? 'textMuted' : 'text'}
                numberOfLines={isEnlarged ? 3 : 2}
                style={isDone && styles.struck}>
                {title}
              </Text>
              {isLarge ? (
                // Large text: the title gets the full width; time and badges share the line under it.
                <View style={styles.metaRowLarge}>
                  {meta}
                  {badges}
                </View>
              ) : (
                meta
              )}
            </View>
            {isLarge ? null : badges}
          </Pressable>
        </View>
      </ReanimatedSwipeable>
    </Animated.View>
  );
};
