import type { Note } from '@/domain/notes';

export type NotesSectionKey = 'pinned' | 'others';
export type NotesListItem = { type: 'header'; key: NotesSectionKey } | { type: 'note'; note: Note };

/** One flat list for FlashList: a Pinned section (with headers) only when something is pinned. */
export const flattenNotes = (pinned: Note[], rest: Note[]): NotesListItem[] => {
  const rows = (notes: Note[]): NotesListItem[] => notes.map((note) => ({ type: 'note', note }));
  if (pinned.length === 0) return rows(rest);
  const others: NotesListItem[] = rest.length > 0 ? [{ type: 'header', key: 'others' }, ...rows(rest)] : [];
  return [{ type: 'header', key: 'pinned' }, ...rows(pinned), ...others];
};

export const notesKeyOf = (item: NotesListItem): string => (item.type === 'header' ? `header-${item.key}` : item.note.id);
export const notesTypeOf = (item: NotesListItem): string => item.type;
