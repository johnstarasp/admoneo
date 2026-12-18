import type { RefObject } from 'react';
import { View, type AccessibilityActionEvent, type AccessibilityActionInfo } from 'react-native';
import type { GestureType } from 'react-native-gesture-handler';
import ReanimatedSwipeable, {
  type SwipeDirection,
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';

import type { IconSpec } from '@/components/icons';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { CategoryColor } from '@/domain/notes';
import { SwipeAction } from '@/features/home/components/SwipeAction';
import { SelectionCheckbox } from '@/features/shared/selection/SelectionCheckbox';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { categoryColor } from '@/theme/category-colors';
import { useTextScale } from '@/theme/useTextScale';

import {
  DRAG_HANDLE_STRIP_WIDTH,
  NOTE_ACTIONS_SWIPE_THRESHOLD,
  NOTE_PIN_SWIPE_THRESHOLD,
  NOTE_SWIPE_FRICTION,
  NOTE_TITLE_LINES,
  NOTE_TITLE_LINES_LARGE,
  ROW_ICON_SIZE,
} from '../constants';
import { DragHandle } from './DragHandle';
import { styles } from './NoteRow.styles';

type NoteRowProps = {
  testID: string;
  title: string;
  /** One line of context under the title; empty for none. */
  preview: string;
  /** The category's colour and icon, or null for a note without a category. */
  color: CategoryColor | null;
  icon: IconSpec | null;
  /** Done / total of a checklist's items, or null (a text note, or no items yet). */
  progress: { done: number; total: number } | null;
  /** The note has an upcoming reminder: a small alarm mark. */
  hasUpcomingReminder: boolean;
  /** Swipe right offers Unpin instead of Pin. */
  pinned: boolean;
  /** An archived note: no swipe right, and swipe left offers Unarchive instead of Archive. */
  archived: boolean;
  a11yLabel: string;
  /** The note actions, and Move up / down while dragging is on. */
  accessibilityActions: AccessibilityActionInfo[];
  onAccessibilityAction: (e: AccessibilityActionEvent) => void;
  onPress: () => void;
  /** A touch on the row starts: closes any row left swiped open. */
  onPressIn: () => void;
  /** A long press on the row body (not the handle): opens the note's actions sheet. */
  onLongPress: () => void;
  /** The hold on the handle that lifts the row (useHandleDragHold); no handle when dragging is off. */
  dragHold?: GestureType;
  /** The swipe-left actions are open (only then are they visible to assistive tech). */
  actionsOpen: boolean;
  /** The swipe-right Pin / Unpin is open (only then is it visible to assistive tech). */
  pinOpen: boolean;
  /** A swipe has started on this row: its actions are drawn. Before that, only empty room of their width. */
  swipeActionsShown: boolean;
  swipeRef: RefObject<SwipeableMethods | null>;
  /** A tap on the revealed Pin / Unpin. */
  onPin: () => void;
  onArchive: () => void;
  onDelete: () => void;
  /** A swipe starts on a closed row. */
  onSwipeStart: () => void;
  onSwipeOpen: (direction: SwipeDirection) => void;
  onSwipeClose: () => void;
  onSwipeWillOpen: (direction: SwipeDirection) => void;
  /** Selection mode: no swipes, a checkbox before the title; tap and long press toggle (onPress / onLongPress). */
  selecting: boolean;
  selected: boolean;
};

/**
 * One note card: category colour bar, icon and title, a preview line, and a drag handle in My order. Swipe right
 * reveals Pin (Unpin), swipe left reveals Archive and Delete, each done by a tap; a long press opens the note's
 * actions sheet (the screen's).
 */
export const NoteRow = ({
  testID,
  title,
  preview,
  color,
  icon,
  progress,
  hasUpcomingReminder,
  pinned,
  archived,
  a11yLabel,
  accessibilityActions,
  onAccessibilityAction,
  onPress,
  onPressIn,
  onLongPress,
  dragHold,
  actionsOpen,
  pinOpen,
  swipeActionsShown,
  swipeRef,
  onPin,
  onArchive,
  onDelete,
  onSwipeStart,
  onSwipeOpen,
  onSwipeClose,
  onSwipeWillOpen,
  selecting,
  selected,
}: NoteRowProps) => {
  const t = useT();
  const { colors, scheme, shadows } = useTheme();
  const { isLarge } = useTextScale();
  const tint = color ? categoryColor(color, scheme) : undefined;
  // Large text: the actions show their icons only (a long Greek label would not fit); assistive tech keeps the label.
  const showLabel = !isLarge;
  return (
    <View testID={testID} style={[styles.card, { backgroundColor: colors.card }, shadows.card]}>
      <ReanimatedSwipeable
        ref={swipeRef}
        enabled={!selecting}
        friction={NOTE_SWIPE_FRICTION}
        leftThreshold={NOTE_PIN_SWIPE_THRESHOLD}
        rightThreshold={NOTE_ACTIONS_SWIPE_THRESHOLD}
        overshootLeft={false}
        overshootRight={false}
        // In My order the handle's strip belongs to the drag: a swipe never starts there.
        hitSlop={dragHold ? { right: -DRAG_HANDLE_STRIP_WIDTH } : undefined}
        containerStyle={[styles.swipe, { backgroundColor: colors.card }]}
        renderLeftActions={
          archived || selecting
            ? undefined
            : () =>
                swipeActionsShown ? (
                  <View
                    style={styles.actions}
                    accessibilityElementsHidden={!pinOpen}
                    importantForAccessibility={pinOpen ? 'auto' : 'no-hide-descendants'}>
                    <SwipeAction
                      icon={pinned ? 'pin-slash' : 'pin'}
                      label={t(pinned ? 'notes.unpin' : 'notes.pin')}
                      bg="tint"
                      onPress={onPin}
                      showLabel={showLabel}
                    />
                  </View>
                ) : (
                  <View testID="note-swipe-pin-room" style={styles.pinRoom} />
                )
        }
        renderRightActions={selecting ? undefined : () =>
          swipeActionsShown ? (
          <View
            style={styles.actions}
            accessibilityElementsHidden={!actionsOpen}
            importantForAccessibility={actionsOpen ? 'auto' : 'no-hide-descendants'}>
            <SwipeAction
              icon={archived ? 'unarchive' : 'archive'}
              label={t(archived ? 'notes.swipeUnarchive' : 'notes.archive')}
              bg="notification"
              onPress={onArchive}
              showLabel={showLabel}
            />
            <SwipeAction icon="trash" label={t('actions.delete')} bg="alarm" onPress={onDelete} showLabel={showLabel} />
          </View>
          ) : (
            <View testID="note-swipe-actions-room" style={styles.actionsRoom} />
          )
        }
        onSwipeableOpenStartDrag={onSwipeStart}
        onSwipeableOpen={onSwipeOpen}
        onSwipeableClose={onSwipeClose}
        onSwipeableWillOpen={onSwipeWillOpen}>
        <View style={[styles.row, { backgroundColor: colors.card }]}>
          <View testID="note-category-bar" style={[styles.bar, { backgroundColor: tint ?? 'transparent' }]} />
          <Pressable
            onPress={onPress}
            onPressIn={onPressIn}
            onLongPress={onLongPress}
            accessibilityLabel={a11yLabel}
            accessibilityRole={selecting ? 'checkbox' : 'button'}
            accessibilityState={selecting ? { checked: selected } : undefined}
            accessibilityActions={selecting ? undefined : accessibilityActions}
            onAccessibilityAction={selecting ? undefined : onAccessibilityAction}
            style={styles.main}>
            <View style={styles.titleRow}>
              {selecting ? <SelectionCheckbox checked={selected} /> : null}
              {icon ? (
                <View style={styles.icon}>
                  <Icon name={icon} size={ROW_ICON_SIZE} tint={tint} />
                </View>
              ) : null}
              <Text
                variant="headline"
                numberOfLines={isLarge ? NOTE_TITLE_LINES_LARGE : NOTE_TITLE_LINES}
                style={styles.title}>
                {title}
              </Text>
              {progress ? (
                <Text variant="callout" color="textMuted" style={styles.progress}>
                  {`${progress.done}/${progress.total}`}
                </Text>
              ) : null}
              {hasUpcomingReminder ? (
                <View style={styles.icon}>
                  <Icon name="alarm" size={ROW_ICON_SIZE} color="textMuted" />
                </View>
              ) : null}
            </View>
            {preview ? (
              <Text variant="callout" color="textMuted" numberOfLines={1}>
                {preview}
              </Text>
            ) : null}
          </Pressable>
          {dragHold ? <DragHandle hold={dragHold} /> : null}
        </View>
      </ReanimatedSwipeable>
    </View>
  );
};
