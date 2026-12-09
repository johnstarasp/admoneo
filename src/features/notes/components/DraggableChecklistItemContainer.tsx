import { memo, type Ref } from 'react';
import { useReorderableDrag } from 'react-native-reorderable-list';

import type { ChecklistItem } from '@/domain/notes';

import type { ChecklistItemHandlers, TextInputHandle } from './checklist-item-handlers';
import { ChecklistItemRowContainer } from './ChecklistItemRowContainer';

type DraggableChecklistItemContainerProps = {
  item: ChecklistItem;
  index: number;
  isFirst: boolean;
  isLast: boolean;
  inputRef: Ref<TextInputHandle>;
  handlers: ChecklistItemHandlers;
  editable: boolean;
};

/** An open item inside the reorderable list: its handle starts the drag. */
const DraggableChecklistItem = ({ index, ...row }: DraggableChecklistItemContainerProps) => {
  const drag = useReorderableDrag();
  return <ChecklistItemRowContainer {...row} openIndex={index} onDragStart={drag} />;
};

export const DraggableChecklistItemContainer = memo(DraggableChecklistItem);
DraggableChecklistItemContainer.displayName = 'DraggableChecklistItemContainer';
