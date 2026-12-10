import { memo, useCallback, useMemo, type Ref } from 'react';
import type { AccessibilityActionEvent, AccessibilityActionInfo } from 'react-native';
import type { GestureType } from 'react-native-gesture-handler';

import type { ChecklistItem } from '@/domain/notes';
import { useT } from '@/i18n';

import { ITEM_ACTIONS } from '../constants';
import { useStrikeSweep } from '../use-strike-sweep';
import type { ChecklistItemHandlers, TextInputHandle } from './checklist-item-handlers';
import { ChecklistItemRow } from './ChecklistItemRow';

type ChecklistItemRowContainerProps = {
  item: ChecklistItem;
  /** The item's place among the open items; null for a done item. */
  openIndex: number | null;
  isFirst: boolean;
  isLast: boolean;
  inputRef: Ref<TextInputHandle>;
  /** One stable object for the whole list, so typing in one item re-renders only that item. */
  handlers: ChecklistItemHandlers;
  editable: boolean;
  /** The hold on the handle that lifts the item; only for an open item. */
  dragHold?: GestureType;
  /** Just ticked: its strike-through sweeps in as it lands in the done group. */
  animateTick?: boolean;
};

/** Binds one item to the editor's handlers, gives it its accessibility actions, and sweeps in a fresh tick. */
const ChecklistItemRowBinding = ({
  item,
  openIndex,
  isFirst,
  isLast,
  inputRef,
  handlers,
  editable,
  dragHold,
  animateTick = false,
}: ChecklistItemRowContainerProps) => {
  const t = useT();
  const { sweeping, strikeStyle, rowStyle } = useStrikeSweep(animateTick && item.done);
  const { id } = item;

  const actions = useMemo(() => {
    const list: AccessibilityActionInfo[] = [];
    if (openIndex !== null && !isFirst) list.push({ name: ITEM_ACTIONS.up, label: t('notes.moveUp') });
    if (openIndex !== null && !isLast) list.push({ name: ITEM_ACTIONS.down, label: t('notes.moveDown') });
    list.push({ name: ITEM_ACTIONS.delete, label: t('actions.delete') });
    return list;
  }, [openIndex, isFirst, isLast, t]);

  const onAccessibilityAction = useCallback(
    (e: AccessibilityActionEvent) => {
      const name = e.nativeEvent.actionName;
      if (name === ITEM_ACTIONS.delete) handlers.onDelete(id);
      else if (openIndex !== null && name === ITEM_ACTIONS.up) handlers.onMove(openIndex, openIndex - 1);
      else if (openIndex !== null && name === ITEM_ACTIONS.down) handlers.onMove(openIndex, openIndex + 1);
    },
    [handlers, id, openIndex],
  );
  const onKeyPress = useCallback(
    (key: string) => {
      if (key === 'Backspace') handlers.onBackspace(id);
    },
    [handlers, id],
  );
  const onToggle = useCallback(() => handlers.onToggle(id), [handlers, id]);
  const onChangeText = useCallback((text: string) => handlers.onChangeText(id, text), [handlers, id]);
  const onSubmit = useCallback(() => handlers.onSubmit(id), [handlers, id]);
  const onFocus = useCallback(() => handlers.onFocus(id), [handlers, id]);

  return (
    <ChecklistItemRow
      testID={`checklist-item-${id}`}
      text={item.text}
      done={item.done}
      editable={editable}
      inputRef={inputRef}
      checkboxLabel={item.text.trim() || t('notes.item')}
      accessibilityActions={actions}
      onAccessibilityAction={onAccessibilityAction}
      onToggle={onToggle}
      onChangeText={onChangeText}
      onSubmit={onSubmit}
      onKeyPress={onKeyPress}
      onFocus={onFocus}
      dragHold={dragHold}
      sweeping={sweeping}
      strikeStyle={strikeStyle}
      rowStyle={rowStyle}
    />
  );
};

export const ChecklistItemRowContainer = memo(ChecklistItemRowBinding);
ChecklistItemRowContainer.displayName = 'ChecklistItemRowContainer';
