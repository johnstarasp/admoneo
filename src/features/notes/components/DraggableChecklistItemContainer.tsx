import type { Ref } from 'react';
import { useReorderableDrag } from 'react-native-reorderable-list';

import type { ChecklistItem } from '@/domain/notes';

import type { ChecklistItemHandlers, TextInputHandle } from './checklist-item-handlers';
import { ChecklistItemRowContainer } from './ChecklistItemRowContainer';

type DraggableChecklistItemContainerProps = {
  item: ChecklistItem;
  index: number;
  count: number;
  inputRef: Ref<TextInputHandle>;
  handlers: ChecklistItemHandlers;
};

/** An open item inside the reorderable list: its handle starts the drag. */
export const DraggableChecklistItemContainer = ({
  item,
  index,
  count,
  inputRef,
  handlers,
}: DraggableChecklistItemContainerProps) => {
  const drag = useReorderableDrag();
  return (
    <ChecklistItemRowContainer
      item={item}
      open={{ index, count }}
      inputRef={inputRef}
      handlers={handlers}
      onDragStart={drag}
    />
  );
};
