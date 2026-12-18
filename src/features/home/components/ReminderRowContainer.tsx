import { memo, useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { AccessibilityActionEvent } from 'react-native';
import { SwipeDirection, type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';

import type { HomeItem } from '@/domain/home';
import { useT } from '@/i18n';
import { formatDayHeader, formatTime } from '@/i18n/format';
import { useLocale } from '@/i18n/use-locale';

import { joinMeta, repeatMeta } from '../format';
import { useCompleteWithCheck } from '../use-complete-with-check';
import type { HomeActionSource } from '../use-home-view-model';
import { ReminderRow } from './ReminderRow';
import { chipsFor } from './row-chips';

/** A row's Done / Snooze come from a swipe, or from the row itself (checkbox, accessibility actions). */
type RowSource = Extract<HomeActionSource, 'swipe' | 'row'>;

export type ReminderRowContainerProps = {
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
  /** Selection mode: a tap (onPress) toggles; the container decides what onPress does. */
  selecting?: boolean;
  selected?: boolean;
  onLongPress?: (item: HomeItem) => void;
};

/**
 * One reminder card's behaviour: texts, swipe (right = Done; left reveals Snooze / Delete), the Done check
 * animation, and the accessibility actions. Draws ReminderRow.
 */
export const ReminderRowContainer = memo(
  ({
    item,
    isOverdue,
    showDay,
    isLast,
    onPress,
    onDone,
    onSnooze,
    onDelete,
    selecting = false,
    selected = false,
    onLongPress,
  }: ReminderRowContainerProps) => {
    const t = useT();
    const { lang, uses24h } = useLocale();
    const swipeRef = useRef<SwipeableMethods>(null);

    const { reminder, occurrence } = item;
    const occId = occurrence.id;
    const isDone = occurrence.status === 'done';
    const canSnooze = !isDone && reminder.status === 'active';

    const time = formatTime(occurrence.fireAt, lang, uses24h);
    const when = showDay ? joinMeta([formatDayHeader(occurrence.fireAt, lang), time]) : time;
    const repeat = repeatMeta(reminder.schedule, t);
    const snoozed =
      !isDone && occurrence.snoozeCount > 0 ? t('edit.snoozedCount', { count: occurrence.snoozeCount }) : null;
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

    /**
     * Snooze / Delete stay in the view tree behind a closed row. Hidden from VoiceOver / TalkBack (and UI
     * tests) until the swipe opens them, or they would act on the row in front instead: the row itself
     * already offers Done / Snooze / Delete as accessibility actions.
     */
    const [openFor, setOpenFor] = useState<string | null>(null);
    // Keyed by occurrence, so a recycled row never shows another occurrence's actions as open.
    const actionsOpen = openFor === occId;

    // FlashList recycles row components: never let an open swipe carry over to another occurrence, not even for a frame.
    // A freshly mounted row starts closed: no reset then.
    const shownId = useRef(occId);
    useLayoutEffect(() => {
      if (shownId.current === occId) return;
      shownId.current = occId;
      swipeRef.current?.reset();
    }, [occId]);

    // The check draws itself, then the data changes (≤ 300 ms later); see useCompleteWithCheck.
    const commitDone = useCallback((source: RowSource) => onDone(occId, source), [onDone, occId]);
    const { complete, checking, checkProps, circleStyle, fillStyle, rowStyle } = useCompleteWithCheck({
      occId,
      isDone,
      onCommit: commitDone,
    });
    const done = complete;
    const doneFromRow = useCallback(() => done('row'), [done]);

    const snoozeFromSwipe = useCallback(() => {
      swipeRef.current?.close();
      onSnooze(occId, 'swipe');
    }, [onSnooze, occId]);

    const remove = useCallback(() => {
      swipeRef.current?.close();
      onDelete(item);
    }, [onDelete, item]);

    const open = () => onPress(item);
    const longPress = () => onLongPress?.(item);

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

    const onSwipeOpen = (direction: SwipeDirection) => setOpenFor(direction === SwipeDirection.LEFT ? occId : null);
    const onSwipeClose = () => setOpenFor(null);
    const onSwipeWillOpen = (direction: SwipeDirection) => {
      if (direction !== SwipeDirection.RIGHT || selecting) return;
      swipeRef.current?.close();
      done('swipe');
    };

    return (
      <ReminderRow
        title={reminder.title}
        when={when}
        tail={tail}
        chips={chipsFor(item)}
        isDone={isDone}
        isOverdue={isOverdue}
        showDay={showDay}
        isLast={isLast}
        canSnooze={canSnooze}
        actionsOpen={actionsOpen}
        a11yLabel={a11yLabel}
        accessibilityActions={accessibilityActions}
        onAccessibilityAction={onAccessibilityAction}
        swipeRef={swipeRef}
        checkStyle={circleStyle}
        checking={checking}
        checkProps={checkProps}
        fillStyle={fillStyle}
        rowStyle={rowStyle}
        onOpen={open}
        onCheck={doneFromRow}
        onSnooze={snoozeFromSwipe}
        onDelete={remove}
        onSwipeOpen={onSwipeOpen}
        onSwipeClose={onSwipeClose}
        onSwipeWillOpen={onSwipeWillOpen}
        selecting={selecting}
        selected={selected}
        onLongPress={longPress}
      />
    );
  },
);
ReminderRowContainer.displayName = 'ReminderRowContainer';
