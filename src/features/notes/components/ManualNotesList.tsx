import type { ReactElement } from 'react';
import type { PanGesture } from 'react-native-gesture-handler';
import type { StyleProp, ViewStyle } from 'react-native';
import {
  NestedReorderableList,
  ScrollViewContainer,
  type ReorderableListRenderItemInfo,
  type ReorderableListReorderEvent,
} from 'react-native-reorderable-list';

import type { Note, NoteCategory } from '@/domain/notes';
import { SectionHeader } from '@/features/home/components/SectionHeader';
import type { NoteSection } from '@/services/note-service';
import { useT } from '@/i18n';

import { SECTION_TITLE_KEYS } from '../constants';
import type { NoteActionHandlers } from '../note-menu';
import type { SwipeGroup } from '../use-swipe-group';
import { DraggableNoteRowContainer } from './DraggableNoteRowContainer';
import { DRAG_SCROLL_INSETS, NO_SCROLL_BARS } from '@/theme';

type ManualNotesListProps = {
  pinned: Note[];
  rest: Note[];
  categories: NoteCategory[];
  upcomingNoteIds: ReadonlySet<string>;
  canDrag: boolean;
  /** Each list's drag pan (limited to the handles), from the container. */
  dragPans: { pinned: PanGesture; rest: PanGesture };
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
};

const keyOf = (note: Note) => note.id;

/**
 * My order: Pinned and the rest are each reorderable within themselves, inside one scroll view. Their drag pans
 * only start on the handles, so a swipe on a row scrolls the page or swipes the row, and a long press opens its actions sheet.
 */
export const ManualNotesList = ({
  pinned,
  rest,
  categories,
  upcomingNoteIds,
  canDrag,
  dragPans,
  header,
  empty,
  contentContainerStyle,
  onMove,
  onMoveStep,
  onOpenNote,
  onShowNoteActions,
  noteActions,
  swipeGroup,
}: ManualNotesListProps) => {
  const t = useT();
  const byId = new Map(categories.map((c) => [c.id, c]));
  const renderRow = (section: NoteSection, count: number, { item, index }: ReorderableListRenderItemInfo<Note>) => (
    <DraggableNoteRowContainer
      note={item}
      category={item.categoryId ? byId.get(item.categoryId) : undefined}
      canDrag={canDrag}
      dragPan={dragPans[section]}
      hasUpcomingReminder={upcomingNoteIds.has(item.id)}
      section={section}
      isFirst={index === 0}
      isLast={index === count - 1}
      onOpen={onOpenNote}
      onShowActions={onShowNoteActions}
      noteActions={noteActions}
      swipeGroup={swipeGroup}
      onMoveStep={onMoveStep}
    />
  );
  const onReorderPinned = ({ from, to }: ReorderableListReorderEvent) => onMove('pinned', from, to);
  const onReorderRest = ({ from, to }: ReorderableListReorderEvent) => onMove('rest', from, to);
  return (
    <ScrollViewContainer {...NO_SCROLL_BARS} {...DRAG_SCROLL_INSETS}
      testID="notes-list"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      onScrollBeginDrag={swipeGroup.closeOpen}
      contentContainerStyle={contentContainerStyle}>
      {header}
      {pinned.length > 0 ? (
        <>
          <SectionHeader title={t(SECTION_TITLE_KEYS.pinned)} />
          <NestedReorderableList
            data={pinned}
            renderItem={(info) => renderRow('pinned', pinned.length, info)}
            keyExtractor={keyOf}
            onReorder={onReorderPinned}
            dragEnabled={canDrag}
            panGesture={dragPans.pinned}
          />
          {rest.length > 0 ? <SectionHeader title={t(SECTION_TITLE_KEYS.others)} /> : null}
        </>
      ) : null}
      <NestedReorderableList
        data={rest}
        renderItem={(info) => renderRow('rest', rest.length, info)}
        keyExtractor={keyOf}
        onReorder={onReorderRest}
        dragEnabled={canDrag}
        panGesture={dragPans.rest}
      />
      {pinned.length === 0 && rest.length === 0 ? empty : null}
    </ScrollViewContainer>
  );
};
