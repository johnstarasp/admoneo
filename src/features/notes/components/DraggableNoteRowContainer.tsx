import { memo } from 'react';
import { useReorderableDrag } from 'react-native-reorderable-list';

import type { Note, NoteCategory } from '@/domain/notes';
import type { NoteSection } from '@/services/note-service';

import type { NoteActionHandlers } from '../note-menu';
import type { SwipeGroup } from '../use-swipe-group';

import { sameCategory } from './note-row-props';
import { NoteRowContainer } from './NoteRowContainer';

type DraggableNoteRowContainerProps = {
  note: Note;
  category: NoteCategory | undefined;
  canDrag: boolean;
  hasUpcomingReminder: boolean;
  section: NoteSection;
  isFirst: boolean;
  isLast: boolean;
  onOpen: (id: string) => void;
  noteActions: NoteActionHandlers;
  swipeGroup: SwipeGroup;
  onMoveStep: (section: NoteSection, id: string, step: -1 | 1) => void;
};

/** A note row inside a reorderable list: its handle starts the drag (only when dragging is on). */
const DraggableNoteRow = ({ canDrag, onMoveStep, ...row }: DraggableNoteRowContainerProps) => {
  const drag = useReorderableDrag();
  return (
    <NoteRowContainer
      {...row}
      onDragStart={canDrag ? drag : undefined}
      onMoveStep={canDrag ? onMoveStep : undefined}
    />
  );
};

/** Same comparison as NoteRowContainer (new but equal note objects on each reload), plus canDrag. */
const sameRow = (a: DraggableNoteRowContainerProps, b: DraggableNoteRowContainerProps): boolean =>
  a.note.id === b.note.id &&
  a.note.updatedAt === b.note.updatedAt &&
  a.note.pinned === b.note.pinned &&
  a.note.archived === b.note.archived &&
  sameCategory(a.category, b.category) &&
  a.canDrag === b.canDrag &&
  a.hasUpcomingReminder === b.hasUpcomingReminder &&
  a.section === b.section &&
  a.isFirst === b.isFirst &&
  a.isLast === b.isLast &&
  a.onOpen === b.onOpen &&
  a.noteActions === b.noteActions &&
  a.swipeGroup === b.swipeGroup &&
  a.onMoveStep === b.onMoveStep;

export const DraggableNoteRowContainer = memo(DraggableNoteRow, sameRow);
DraggableNoteRowContainer.displayName = 'DraggableNoteRowContainer';
