import { memo, useCallback } from 'react';

import { categoryDisplayName, displayTitle, previewLine, type Note, type NoteCategory } from '@/domain/notes';
import { useT } from '@/i18n';

import { categoryIconSpec } from '../constants';
import { NoteRow } from './NoteRow';

type NoteRowContainerProps = {
  note: Note;
  category: NoteCategory | undefined;
  onOpen: (id: string) => void;
  onLongPress: (note: Note) => void;
  onDragStart?: () => void;
};

/** Turns a note into its row's texts, category look and handlers. */
export const NoteRowContainer = memo(({ note, category, onOpen, onLongPress, onDragStart }: NoteRowContainerProps) => {
  const t = useT();
  const title = displayTitle(note) || t('notes.untitled');
  const categoryName = category ? categoryDisplayName(category, t) : '';
  const a11yLabel = [title, categoryName, note.pinned && !note.archived ? t('notes.pinnedNote') : '']
    .filter(Boolean)
    .join(', ');
  const open = useCallback(() => onOpen(note.id), [onOpen, note.id]);
  const longPress = useCallback(() => onLongPress(note), [onLongPress, note]);
  return (
    <NoteRow
      testID={`note-row-${note.id}`}
      title={title}
      preview={previewLine(note)}
      color={category?.color ?? null}
      icon={category ? categoryIconSpec(category.icon) : null}
      a11yLabel={a11yLabel}
      onPress={open}
      onLongPress={longPress}
      onDragStart={onDragStart}
    />
  );
});
NoteRowContainer.displayName = 'NoteRowContainer';
