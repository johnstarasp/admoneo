import { memo, type Ref } from 'react';
import type { PanGesture } from 'react-native-gesture-handler';
import { useReorderableDrag } from 'react-native-reorderable-list';

import type { ChecklistItem } from '@/domain/notes';

import { useHandleDragHold } from '../use-handle-drag-hold';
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
  /** The list's drag pan: the handle's hold runs alongside it. */
  dragPan: PanGesture;
};

/** An open item inside the reorderable list: its handle starts the drag. */
const DraggableChecklistItem = ({ index, dragPan, ...row }: DraggableChecklistItemContainerProps) => {
  const drag = useReorderableDrag();
  const dragHold = useHandleDragHold(drag, dragPan);
  return <ChecklistItemRowContainer {...row} openIndex={index} dragHold={dragHold} />;
};

export const DraggableChecklistItemContainer = memo(DraggableChecklistItem);
DraggableChecklistItemContainer.displayName = 'DraggableChecklistItemContainer';
