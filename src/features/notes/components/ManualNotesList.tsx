import type { ReactElement } from 'react';
import type { PanGesture } from 'react-native-gesture-handler';
import type { StyleProp, ViewStyle } from 'react-native';
import ReorderableList, {
  type ReorderableListRenderItemInfo,
  type ReorderableListReorderEvent,
} from 'react-native-reorderable-list';

import type { Note, NoteCategory } from '@/domain/notes';
import { SectionHeader } from '@/features/home/components/SectionHeader';
import type { NoteSection } from '@/services/note-service';
import { useT } from '@/i18n';
import { DRAG_SCROLL_INSETS, NO_SCROLL_BARS } from '@/theme';

import { MANUAL_LIST_INITIAL_ROWS, MANUAL_LIST_WINDOW_SIZE, SECTION_TITLE_KEYS } from '../constants';
import type { NoteActionHandlers } from '../note-menu';
import { flattenNotes, notesKeyOf, sectionMoveOf, type NotesListItem } from '../notes-list';
import type { SwipeGroup } from '../use-swipe-group';
import { DraggableNoteRowContainer } from './DraggableNoteRowContainer';

type ManualNotesListProps = {
  pinned: Note[];
  rest: Note[];
  categories: NoteCategory[];
  upcomingNoteIds: ReadonlySet<string>;
  canDrag: boolean;
  /** The list's drag pan (limited to the handles), from the container. */
  dragPan: PanGesture;
  header: ReactElement;
  empty: ReactElement | null;
  contentContainerStyle: StyleProp<ViewStyle>;
  onMove: (section: NoteSection, fromIndex: number, toIndex: number) => void;
  onMoveStep: (section: NoteSection, id: string, step: -1 | 1) => void;
  onOpenNote: (id: string) => void;
  /** A long press on a row: the screen's actions sheet for that note. */
  onShowNoteActions: (note: Note) => void;
  noteActions: NoteActionHandlers;
  swipeGroup: SwipeGroup;
  /** Selection mode, and the selected note ids. */
  selecting: boolean;
  selected: ReadonlySet<string>;
  onToggleSelect: (id: string) => void;
};

/**
 * My order: one virtualized reorderable list (Pinned header, pinned notes, Notes header, the rest), so only the rows
 * near the screen are drawn, however many notes there are. Each note moves within its own section; a drop past the
 * section's edge lands on that edge. The drag pan only starts on the handles, so a swipe on a row scrolls the list or
 * swipes the row, and a long press opens its actions sheet.
 */
export const ManualNotesList = ({
  pinned,
  rest,
  categories,
  upcomingNoteIds,
  canDrag,
  dragPan,
  header,
  empty,
  contentContainerStyle,
  onMove,
  onMoveStep,
  onOpenNote,
  onShowNoteActions,
  noteActions,
  swipeGroup,
  selecting,
  selected,
  onToggleSelect,
}: ManualNotesListProps) => {
  const t = useT();
  const byId = new Map(categories.map((c) => [c.id, c]));
  const items = flattenNotes(pinned, rest);
  const renderItem = ({ item }: ReorderableListRenderItemInfo<NotesListItem>) =>
    item.type === 'header' ? (
      <SectionHeader title={t(SECTION_TITLE_KEYS[item.key])} />
    ) : (
      <DraggableNoteRowContainer
        note={item.note}
        category={item.note.categoryId ? byId.get(item.note.categoryId) : undefined}
        canDrag={canDrag}
        dragPan={dragPan}
        hasUpcomingReminder={upcomingNoteIds.has(item.note.id)}
        section={item.section}
        isFirst={item.index === 0}
        isLast={item.isLast}
        onOpen={onOpenNote}
        onShowActions={onShowNoteActions}
        noteActions={noteActions}
        swipeGroup={swipeGroup}
        selecting={selecting}
        selected={selected.has(item.note.id)}
        onToggleSelect={onToggleSelect}
        onMoveStep={onMoveStep}
      />
    );
  const onReorder = ({ from, to }: ReorderableListReorderEvent) => {
    const move = sectionMoveOf(items, from, to);
    if (move) onMove(move.section, move.from, move.to);
  };
  return (
    <ReorderableList
      {...NO_SCROLL_BARS}
      {...DRAG_SCROLL_INSETS}
      testID="notes-list"
      data={items}
      renderItem={renderItem}
      keyExtractor={notesKeyOf}
      onReorder={onReorder}
      dragEnabled={canDrag}
      extraData={selected}
      panGesture={dragPan}
      ListHeaderComponent={header}
      ListEmptyComponent={empty ?? undefined}
      initialNumToRender={MANUAL_LIST_INITIAL_ROWS}
      windowSize={MANUAL_LIST_WINDOW_SIZE}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      onScrollBeginDrag={swipeGroup.closeOpen}
      contentContainerStyle={contentContainerStyle}
    />
  );
};
