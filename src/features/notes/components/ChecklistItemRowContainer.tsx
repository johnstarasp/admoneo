import type { Ref } from 'react';
import type { AccessibilityActionEvent, AccessibilityActionInfo } from 'react-native';

import type { ChecklistItem } from '@/domain/notes';
import { useT } from '@/i18n';

import { ITEM_ACTIONS } from '../constants';
import type { ChecklistItemHandlers, TextInputHandle } from './checklist-item-handlers';
import { ChecklistItemRow } from './ChecklistItemRow';

type ChecklistItemRowContainerProps = {
  item: ChecklistItem;
  /** The item's place among the open items, and how many there are; null for a done item. */
  open: { index: number; count: number } | null;
  inputRef: Ref<TextInputHandle>;
  handlers: ChecklistItemHandlers;
  onDragStart?: () => void;
};

/** Binds one item to the editor's handlers and gives it its accessibility actions. */
export const ChecklistItemRowContainer = ({
  item,
  open,
  inputRef,
  handlers,
  onDragStart,
}: ChecklistItemRowContainerProps) => {
  const t = useT();
  const { id } = item;
  const actions: AccessibilityActionInfo[] = [];
  if (open && open.index > 0) actions.push({ name: ITEM_ACTIONS.up, label: t('notes.moveUp') });
  if (open && open.index < open.count - 1) actions.push({ name: ITEM_ACTIONS.down, label: t('notes.moveDown') });
  actions.push({ name: ITEM_ACTIONS.delete, label: t('actions.delete') });

  const onAccessibilityAction = (e: AccessibilityActionEvent) => {
    const name = e.nativeEvent.actionName;
    if (name === ITEM_ACTIONS.delete) handlers.onDelete(id);
    else if (open && name === ITEM_ACTIONS.up) handlers.onMove(open.index, open.index - 1);
    else if (open && name === ITEM_ACTIONS.down) handlers.onMove(open.index, open.index + 1);
  };
  const onKeyPress = (key: string) => {
    if (key === 'Backspace') handlers.onBackspace(id);
  };

  return (
    <ChecklistItemRow
      testID={`checklist-item-${id}`}
      text={item.text}
      done={item.done}
      inputRef={inputRef}
      checkboxLabel={item.text.trim() || t('notes.item')}
      accessibilityActions={actions}
      onAccessibilityAction={onAccessibilityAction}
      onToggle={() => handlers.onToggle(id)}
      onChangeText={(text) => handlers.onChangeText(id, text)}
      onSubmit={() => handlers.onSubmit(id)}
      onKeyPress={onKeyPress}
      onFocus={() => handlers.onFocus(id)}
      onDragStart={onDragStart}
    />
  );
};
