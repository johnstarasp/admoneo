import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { type AccessibilityActionEvent, type AccessibilityActionInfo } from 'react-native';
import type { GestureType } from 'react-native-gesture-handler';
import { SwipeDirection, type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';

import { categoryDisplayName, checklistProgress, displayTitle, previewLine, type Note, type NoteCategory } from '@/domain/notes';
import { useT } from '@/i18n';
import type { NoteSection } from '@/services/note-service';

import { categoryIconSpec, ROW_ACTIONS } from '../constants';
import { noteMenuActions, type NoteActionHandlers } from '../note-menu';
import type { SwipeGroup } from '../use-swipe-group';
import { NoteRow } from './NoteRow';
import { sameCategory } from './note-row-props';

export type NoteRowContainerProps = {
  note: Note;
  category: NoteCategory | undefined;
  /** The note has an upcoming reminder. */
  hasUpcomingReminder: boolean;
  onOpen: (id: string) => void;
  /** A long press on the row: the screen opens its one actions sheet for this note. Stable. */
  onShowActions: (note: Note) => void;
  /** Pin, Make reminder, Archive, Delete: stable, from the view model. */
  noteActions: NoteActionHandlers;
  /** The list's rows: only one is open at a time. */
  swipeGroup: SwipeGroup;
  /** The hold on the handle that lifts the row; given only while dragging is on. */
  dragHold?: GestureType;
  /** Move up / down actions: given only while dragging is on. */
  section?: NoteSection;
  isFirst?: boolean;
  isLast?: boolean;
  onMoveStep?: (section: NoteSection, id: string, step: -1 | 1) => void;
  /** Selection mode: tap and long press call onToggleSelect instead of opening the note or its sheet. */
  selecting?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
};

/** Turns a note into its row's texts, category look, swipe, long press and accessibility actions. Draws NoteRow. */
const NoteRowContainerView = ({
  note,
  category,
  hasUpcomingReminder,
  onOpen,
  onShowActions,
  noteActions,
  swipeGroup,
  dragHold,
  section,
  isFirst,
  isLast,
  onMoveStep,
  selecting = false,
  selected = false,
  onToggleSelect,
}: NoteRowContainerProps) => {
  const t = useT();
  const swipeRef = useRef<SwipeableMethods>(null);
  /**
   * The swipe actions stay in the view tree behind a closed row: hidden from VoiceOver / TalkBack (and UI tests) until
   * the swipe opens their side. Keyed by note, so a recycled row never shows another note's actions as open.
   */
  const [openSide, setOpenSide] = useState<{ id: string; side: SwipeDirection } | null>(null);
  /**
   * The swipe actions are drawn only from a row's first swipe: a long list mounts hundreds of rows, most never
   * swiped. Keyed by note like `openSide`.
   */
  const [swipedFor, setSwipedFor] = useState<string | null>(null);
  const onSwipeStart = useCallback(() => setSwipedFor(note.id), [note.id]);

  // FlashList recycles row components: never let an open swipe carry over to another note, not even for a frame.
  // A freshly mounted row starts closed: no reset then (a long list mounts hundreds of rows at once).
  const shownId = useRef(note.id);
  useLayoutEffect(() => {
    if (shownId.current === note.id) return;
    shownId.current = note.id;
    swipeRef.current?.reset();
  }, [note.id]);

  const title = displayTitle(note) || t('notes.untitled');
  const categoryName = category ? categoryDisplayName(category, t) : '';
  const { done, total } = checklistProgress(note.items);
  const progress = note.kind === 'checklist' && total > 0 ? { done, total } : null;
  const a11yLabel = [
    title,
    categoryName,
    progress ? t('notes.progressA11y', progress) : '',
    note.pinned && !note.archived ? t('notes.pinnedNote') : '',
    hasUpcomingReminder ? t('notes.reminderSet') : '',
  ]
    .filter(Boolean)
    .join(', ');
  const open = useCallback(() => onOpen(note.id), [onOpen, note.id]);

  const menuActions = useMemo(() => noteMenuActions(note, t, noteActions), [note, t, noteActions]);
  const showActions = useCallback(() => onShowActions(note), [onShowActions, note]);
  const toggle = useCallback(() => onToggleSelect?.(note.id), [onToggleSelect, note.id]);

  const canMove = section !== undefined && onMoveStep !== undefined;
  const accessibilityActions = useMemo(() => {
    const actions: AccessibilityActionInfo[] = menuActions.map((a) => ({ name: a.key, label: a.label }));
    if (canMove && !isFirst) actions.push({ name: ROW_ACTIONS.up, label: t('notes.moveUp') });
    if (canMove && !isLast) actions.push({ name: ROW_ACTIONS.down, label: t('notes.moveDown') });
    return actions;
  }, [menuActions, canMove, isFirst, isLast, t]);
  const onAccessibilityAction = useCallback(
    (e: AccessibilityActionEvent) => {
      const name = e.nativeEvent.actionName;
      const action = menuActions.find((a) => a.key === name);
      if (action) action.onPress();
      else if (section !== undefined && onMoveStep && (name === ROW_ACTIONS.up || name === ROW_ACTIONS.down)) {
        onMoveStep(section, note.id, name === ROW_ACTIONS.up ? -1 : 1);
      }
    },
    [menuActions, onMoveStep, section, note.id],
  );

  const archive = useCallback(() => {
    swipeRef.current?.close();
    noteActions.onToggleArchive(note);
  }, [noteActions, note]);
  const remove = useCallback(() => {
    swipeRef.current?.close();
    noteActions.onDelete(note);
  }, [noteActions, note]);

  const pin = useCallback(() => {
    swipeRef.current?.close();
    noteActions.onTogglePin(note);
  }, [noteActions, note]);

  // A swipe only opens its side (Pin, or Archive / Delete); a tap on an action does it.
  const onSwipeWillOpen = () => {
    if (swipeRef.current) swipeGroup.willOpen(swipeRef.current);
  };
  const onSwipeOpen = (direction: SwipeDirection) => setOpenSide({ id: note.id, side: direction });
  const onSwipeClose = () => {
    setOpenSide(null);
    if (swipeRef.current) swipeGroup.closed(swipeRef.current);
  };

  return (
    <NoteRow
      testID={`note-row-${note.id}`}
      title={title}
      preview={previewLine(note)}
      color={category?.color ?? null}
      icon={category ? categoryIconSpec(category.icon) : null}
      progress={progress}
      hasUpcomingReminder={hasUpcomingReminder}
      pinned={note.pinned}
      archived={note.archived}
      a11yLabel={a11yLabel}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={onAccessibilityAction}
      onPress={selecting ? toggle : open}
      onPressIn={swipeGroup.closeOpen}
      onLongPress={selecting ? toggle : showActions}
      dragHold={dragHold}
      actionsOpen={openSide?.id === note.id && openSide.side === SwipeDirection.LEFT}
      pinOpen={openSide?.id === note.id && openSide.side === SwipeDirection.RIGHT}
      swipeActionsShown={swipedFor === note.id}
      onSwipeStart={onSwipeStart}
      swipeRef={swipeRef}
      onPin={pin}
      onArchive={archive}
      onDelete={remove}
      onSwipeOpen={onSwipeOpen}
      onSwipeClose={onSwipeClose}
      onSwipeWillOpen={onSwipeWillOpen}
      selecting={selecting}
      selected={selected}
    />
  );
};

/**
 * Every reload hands over new note objects, so the memo compares what the row shows: the note's id, last change,
 * pin and archive state, its category's look, its place, and the handlers (stable in the view model).
 */
const sameRow = (a: NoteRowContainerProps, b: NoteRowContainerProps): boolean =>
  a.note.id === b.note.id &&
  a.note.updatedAt === b.note.updatedAt &&
  a.note.pinned === b.note.pinned &&
  a.note.archived === b.note.archived &&
  sameCategory(a.category, b.category) &&
  a.hasUpcomingReminder === b.hasUpcomingReminder &&
  a.onOpen === b.onOpen &&
  a.onShowActions === b.onShowActions &&
  a.noteActions === b.noteActions &&
  a.swipeGroup === b.swipeGroup &&
  a.dragHold === b.dragHold &&
  a.section === b.section &&
  a.isFirst === b.isFirst &&
  a.isLast === b.isLast &&
  a.onMoveStep === b.onMoveStep &&
  a.selecting === b.selecting &&
  a.selected === b.selected &&
  a.onToggleSelect === b.onToggleSelect;

export const NoteRowContainer = memo(NoteRowContainerView, sameRow);
NoteRowContainer.displayName = 'NoteRowContainer';
