import { memo, useCallback, useMemo } from 'react';
import type { AccessibilityActionEvent, AccessibilityActionInfo } from 'react-native';

import { categoryDisplayName, checklistProgress, displayTitle, previewLine, type Note, type NoteCategory } from '@/domain/notes';
import { useT } from '@/i18n';
import type { NoteSection } from '@/services/note-service';

import { categoryIconSpec, ROW_ACTIONS } from '../constants';
import { NoteRow } from './NoteRow';
import { sameCategory } from './note-row-props';

export type NoteRowContainerProps = {
  note: Note;
  category: NoteCategory | undefined;
  /** The note has an upcoming reminder. */
  hasUpcomingReminder: boolean;
  onOpen: (id: string) => void;
  onLongPress: (note: Note) => void;
  onDragStart?: () => void;
  /** Move up / down actions: given only while dragging is on. */
  section?: NoteSection;
  isFirst?: boolean;
  isLast?: boolean;
  onMoveStep?: (section: NoteSection, id: string, step: -1 | 1) => void;
};

/** Turns a note into its row's texts, category look, accessibility actions and handlers. */
const NoteRowContainerView = ({
  note,
  category,
  hasUpcomingReminder,
  onOpen,
  onLongPress,
  onDragStart,
  section,
  isFirst,
  isLast,
  onMoveStep,
}: NoteRowContainerProps) => {
  const t = useT();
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
  const longPress = useCallback(() => onLongPress(note), [onLongPress, note]);
  const canMove = section !== undefined && onMoveStep !== undefined;
  const accessibilityActions = useMemo(() => {
    const actions: AccessibilityActionInfo[] = [{ name: ROW_ACTIONS.more, label: t('notes.moreActions') }];
    if (canMove && !isFirst) actions.push({ name: ROW_ACTIONS.up, label: t('notes.moveUp') });
    if (canMove && !isLast) actions.push({ name: ROW_ACTIONS.down, label: t('notes.moveDown') });
    return actions;
  }, [canMove, isFirst, isLast, t]);
  const onAccessibilityAction = useCallback(
    (e: AccessibilityActionEvent) => {
      const name = e.nativeEvent.actionName;
      if (name === ROW_ACTIONS.more) onLongPress(note);
      else if (section !== undefined && onMoveStep && (name === ROW_ACTIONS.up || name === ROW_ACTIONS.down)) {
        onMoveStep(section, note.id, name === ROW_ACTIONS.up ? -1 : 1);
      }
    },
    [onLongPress, onMoveStep, section, note],
  );
  return (
    <NoteRow
      testID={`note-row-${note.id}`}
      title={title}
      preview={previewLine(note)}
      color={category?.color ?? null}
      icon={category ? categoryIconSpec(category.icon) : null}
      progress={progress}
      hasUpcomingReminder={hasUpcomingReminder}
      a11yLabel={a11yLabel}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={onAccessibilityAction}
      onPress={open}
      onLongPress={longPress}
      onDragStart={onDragStart}
    />
  );
};

/**
 * Every reload hands over new note objects, so the memo compares what the row shows: the note's id and
 * last change, its category's look, its place, and the handlers (stable in the view model).
 */
const sameRow = (a: NoteRowContainerProps, b: NoteRowContainerProps): boolean =>
  a.note.id === b.note.id &&
  a.note.updatedAt === b.note.updatedAt &&
  sameCategory(a.category, b.category) &&
  a.hasUpcomingReminder === b.hasUpcomingReminder &&
  a.onOpen === b.onOpen &&
  a.onLongPress === b.onLongPress &&
  a.onDragStart === b.onDragStart &&
  a.section === b.section &&
  a.isFirst === b.isFirst &&
  a.isLast === b.isLast &&
  a.onMoveStep === b.onMoveStep;

export const NoteRowContainer = memo(NoteRowContainerView, sameRow);
NoteRowContainer.displayName = 'NoteRowContainer';
