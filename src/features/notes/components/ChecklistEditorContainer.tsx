import { useCallback, useEffect, useMemo, useRef } from 'react';

import type { ChecklistItem } from '@/domain/notes';

import { FOCUS_RETRY_FRAMES } from '../constants';
import { useHandleDragPan } from '../use-handle-drag-pan';
import type { ChecklistItemHandlers, TextInputHandle } from './checklist-item-handlers';
import { ChecklistEditor } from './ChecklistEditor';

type ChecklistEditorContainerProps = {
  items: ChecklistItem[];
  /** The item to focus next, or null; `onFocusHandled` is called once it has focus. */
  focusItemId: string | null;
  /** Backspace removed the first item of its group: focus goes to the title (`onFocusTitle`). */
  focusTitle: boolean;
  onFocusHandled: () => void;
  onFocusTitle: () => void;
  /** False while a convert runs: the items are read-only. */
  editable: boolean;
  onAddItemAfter: (afterId: string | null) => void;
  onEditItem: (id: string, text: string) => void;
  onDeleteItem: (id: string) => void;
  onRemoveItemIfEmpty: (id: string) => void;
  onToggleItem: (id: string) => void;
  onMoveOpenItem: (fromIndex: number, toIndex: number) => void;
  onUntickAll: () => void;
  onItemFocused: (id: string) => void;
  /** The item just ticked (useChecklistTick): its strike-through sweeps in. */
  tickedId?: string | null;
};

/** The checklist's behaviour: splits open and done items, keeps each item's field to move focus, and the drag pan. */
export const ChecklistEditorContainer = ({
  items,
  focusItemId,
  focusTitle,
  onFocusHandled,
  onFocusTitle,
  editable,
  onAddItemAfter,
  onEditItem,
  onDeleteItem,
  onRemoveItemIfEmpty,
  onToggleItem,
  onMoveOpenItem,
  onUntickAll,
  onItemFocused,
  tickedId = null,
}: ChecklistEditorContainerProps) => {
  const dragPan = useHandleDragPan();
  const openItems = useMemo(() => items.filter((i) => !i.done), [items]);
  const doneItems = useMemo(() => items.filter((i) => i.done), [items]);

  // Each item's field, so Return / backspace / title Return can move focus to an item.
  const inputs = useRef(new Map<string, TextInputHandle>());
  const refs = useRef(new Map<string, (input: TextInputHandle | null) => void>());
  const inputRefFor = useCallback((id: string) => {
    let ref = refs.current.get(id);
    if (!ref) {
      ref = (input: TextInputHandle | null) => {
        if (input) inputs.current.set(id, input);
        else inputs.current.delete(id);
      };
      refs.current.set(id, ref);
    }
    return ref;
  }, []);

  // A new item's field may mount a frame or two later (the list renders in batches): wait for it briefly.
  useEffect(() => {
    if (focusItemId === null) return;
    let frame: number | null = null;
    let tries = 0;
    const attempt = () => {
      const input = inputs.current.get(focusItemId);
      if (input || tries >= FOCUS_RETRY_FRAMES) {
        input?.focus();
        onFocusHandled();
        return;
      }
      tries += 1;
      frame = requestAnimationFrame(attempt);
    };
    attempt();
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [focusItemId, onFocusHandled]);

  useEffect(() => {
    if (!focusTitle) return;
    onFocusTitle();
    onFocusHandled();
  }, [focusTitle, onFocusTitle, onFocusHandled]);

  const handlers = useMemo<ChecklistItemHandlers>(
    () => ({
      onToggle: onToggleItem,
      onChangeText: onEditItem,
      onSubmit: onAddItemAfter,
      onBackspace: onRemoveItemIfEmpty,
      onFocus: onItemFocused,
      onDelete: onDeleteItem,
      onMove: onMoveOpenItem,
    }),
    [onToggleItem, onEditItem, onAddItemAfter, onRemoveItemIfEmpty, onItemFocused, onDeleteItem, onMoveOpenItem],
  );
  const onAddItem = useCallback(() => onAddItemAfter(null), [onAddItemAfter]);

  return (
    <ChecklistEditor
      openItems={openItems}
      doneItems={doneItems}
      dragPan={dragPan}
      inputRefFor={inputRefFor}
      handlers={handlers}
      editable={editable}
      onAddItem={onAddItem}
      onUntickAll={onUntickAll}
      tickedId={tickedId}
    />
  );
};
