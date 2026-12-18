import { memo } from 'react';
import type { PanGesture } from 'react-native-gesture-handler';
import { useReorderableDrag } from 'react-native-reorderable-list';

import type { Note, NoteCategory } from '@/domain/notes';
import type { NoteSection } from '@/services/note-service';

import type { NoteActionHandlers } from '../note-menu';
import { useHandleDragHold } from '../use-handle-drag-hold';
import type { SwipeGroup } from '../use-swipe-group';

import { sameCategory } from './note-row-props';
import { NoteRowContainer } from './NoteRowContainer';

type DraggableNoteRowContainerProps = {
  note: Note;
  category: NoteCategory | undefined;
  canDrag: boolean;
  /** The list's drag pan: the handle's hold runs alongside it. */
  dragPan: PanGesture;
  hasUpcomingReminder: boolean;
  section: NoteSection;
  isFirst: boolean;
  isLast: boolean;
  onOpen: (id: string) => void;
  onShowActions: (note: Note) => void;
  noteActions: NoteActionHandlers;
  swipeGroup: SwipeGroup;
  onMoveStep: (section: NoteSection, id: string, step: -1 | 1) => void;
  selecting?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
};

/** A note row inside a reorderable list: its handle starts the drag (only when dragging is on). */
const DraggableNoteRow = ({ canDrag, dragPan, onMoveStep, ...row }: DraggableNoteRowContainerProps) => {
  const drag = useReorderableDrag();
  const dragHold = useHandleDragHold(canDrag ? drag : undefined, dragPan);
  return (
    <NoteRowContainer
      {...row}
      dragHold={dragHold}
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
  a.dragPan === b.dragPan &&
  a.hasUpcomingReminder === b.hasUpcomingReminder &&
  a.section === b.section &&
  a.isFirst === b.isFirst &&
  a.isLast === b.isLast &&
  a.onOpen === b.onOpen &&
  a.onShowActions === b.onShowActions &&
  a.noteActions === b.noteActions &&
  a.swipeGroup === b.swipeGroup &&
  a.onMoveStep === b.onMoveStep &&
  a.selecting === b.selecting &&
  a.selected === b.selected &&
  a.onToggleSelect === b.onToggleSelect;

export const DraggableNoteRowContainer = memo(DraggableNoteRow, sameRow);
DraggableNoteRowContainer.displayName = 'DraggableNoteRowContainer';
