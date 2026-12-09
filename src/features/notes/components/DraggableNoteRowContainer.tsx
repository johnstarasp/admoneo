import { memo } from 'react';
import { useReorderableDrag } from 'react-native-reorderable-list';

import type { Note, NoteCategory } from '@/domain/notes';

import { NoteRowContainer } from './NoteRowContainer';

type DraggableNoteRowContainerProps = {
  note: Note;
  category: NoteCategory | undefined;
  canDrag: boolean;
  onOpen: (id: string) => void;
  onLongPress: (note: Note) => void;
};

/** A note row inside a reorderable list: its handle starts the drag (only when dragging is on). */
export const DraggableNoteRowContainer = memo(({ canDrag, ...row }: DraggableNoteRowContainerProps) => {
  const drag = useReorderableDrag();
  return <NoteRowContainer {...row} onDragStart={canDrag ? drag : undefined} />;
});
DraggableNoteRowContainer.displayName = 'DraggableNoteRowContainer';
