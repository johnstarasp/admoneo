import type { ReactElement } from 'react';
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
import { DraggableNoteRowContainer } from './DraggableNoteRowContainer';

type ManualNotesListProps = {
  pinned: Note[];
  rest: Note[];
  categories: NoteCategory[];
  canDrag: boolean;
  header: ReactElement;
  empty: ReactElement | null;
  contentContainerStyle: StyleProp<ViewStyle>;
  onMove: (section: NoteSection, fromIndex: number, toIndex: number) => void;
  onMoveStep: (section: NoteSection, id: string, step: -1 | 1) => void;
  onOpenNote: (id: string) => void;
  onLongPressNote: (note: Note) => void;
};

const keyOf = (note: Note) => note.id;

/** My order: Pinned and the rest are each reorderable within themselves, inside one scroll view. */
export const ManualNotesList = ({
  pinned,
  rest,
  categories,
  canDrag,
  header,
  empty,
  contentContainerStyle,
  onMove,
  onMoveStep,
  onOpenNote,
  onLongPressNote,
}: ManualNotesListProps) => {
  const t = useT();
  const byId = new Map(categories.map((c) => [c.id, c]));
  const renderRow = (section: NoteSection, count: number, { item, index }: ReorderableListRenderItemInfo<Note>) => (
    <DraggableNoteRowContainer
      note={item}
      category={item.categoryId ? byId.get(item.categoryId) : undefined}
      canDrag={canDrag}
      section={section}
      isFirst={index === 0}
      isLast={index === count - 1}
      onOpen={onOpenNote}
      onLongPress={onLongPressNote}
      onMoveStep={onMoveStep}
    />
  );
  const onReorderPinned = ({ from, to }: ReorderableListReorderEvent) => onMove('pinned', from, to);
  const onReorderRest = ({ from, to }: ReorderableListReorderEvent) => onMove('rest', from, to);
  return (
    <ScrollViewContainer
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentInsetAdjustmentBehavior="automatic"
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
      />
      {pinned.length === 0 && rest.length === 0 ? empty : null}
    </ScrollViewContainer>
  );
};
