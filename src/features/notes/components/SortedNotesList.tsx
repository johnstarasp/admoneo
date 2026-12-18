import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { useMemo, type ReactElement } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import type { Note, NoteCategory } from '@/domain/notes';
import { SectionHeader } from '@/features/home/components/SectionHeader';
import { useT } from '@/i18n';

import { SECTION_TITLE_KEYS } from '../constants';
import type { NoteActionHandlers } from '../note-menu';
import { flattenNotes, notesKeyOf, notesTypeOf, type NotesListItem } from '../notes-list';
import type { SwipeGroup } from '../use-swipe-group';
import { NoteRowContainer } from './NoteRowContainer';
import { NO_SCROLL_BARS } from '@/theme';

type SortedNotesListProps = {
  pinned: Note[];
  rest: Note[];
  categories: NoteCategory[];
  upcomingNoteIds: ReadonlySet<string>;
  header: ReactElement;
  empty: ReactElement | null;
  contentContainerStyle: StyleProp<ViewStyle>;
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

/** Newest / Oldest first: a virtualized list, no dragging. */
export const SortedNotesList = ({
  pinned,
  rest,
  categories,
  upcomingNoteIds,
  header,
  empty,
  contentContainerStyle,
  onOpenNote,
  onShowNoteActions,
  noteActions,
  swipeGroup,
  selecting,
  selected,
  onToggleSelect,
}: SortedNotesListProps) => {
  const t = useT();
  const byId = new Map(categories.map((c) => [c.id, c]));
  // Rows re-render when the reminder marks or the selection change.
  const extraData = useMemo(() => [upcomingNoteIds, selected], [upcomingNoteIds, selected]);
  const renderItem: ListRenderItem<NotesListItem> = ({ item }) =>
    item.type === 'header' ? (
      <SectionHeader title={t(SECTION_TITLE_KEYS[item.key])} />
    ) : (
      <NoteRowContainer
        note={item.note}
        category={item.note.categoryId ? byId.get(item.note.categoryId) : undefined}
        hasUpcomingReminder={upcomingNoteIds.has(item.note.id)}
        onOpen={onOpenNote}
        onShowActions={onShowNoteActions}
        noteActions={noteActions}
        swipeGroup={swipeGroup}
        selecting={selecting}
        selected={selected.has(item.note.id)}
        onToggleSelect={onToggleSelect}
      />
    );
  return (
    <FlashList {...NO_SCROLL_BARS}
      data={flattenNotes(pinned, rest)}
      renderItem={renderItem}
      extraData={extraData}
      keyExtractor={notesKeyOf}
      getItemType={notesTypeOf}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      onScrollBeginDrag={swipeGroup.closeOpen}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={contentContainerStyle}
    />
  );
};
