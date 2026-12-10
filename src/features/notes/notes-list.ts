import type { Note } from '@/domain/notes';
import type { NoteSection } from '@/services/note-service';

export type NotesSectionKey = 'pinned' | 'others';
/** A note row knows its section and its place in it (Move up / down, and where a drop lands). */
export type NotesListNote = { type: 'note'; note: Note; section: NoteSection; index: number; isLast: boolean };
export type NotesListItem = { type: 'header'; key: NotesSectionKey } | NotesListNote;

/** One flat list for FlashList and the reorderable list: a Pinned section (with headers) only when something is pinned. */
export const flattenNotes = (pinned: Note[], rest: Note[]): NotesListItem[] => {
  const rows = (notes: Note[], section: NoteSection): NotesListItem[] =>
    notes.map((note, index) => ({ type: 'note', note, section, index, isLast: index === notes.length - 1 }));
  if (pinned.length === 0) return rows(rest, 'rest');
  const others: NotesListItem[] = rest.length > 0 ? [{ type: 'header', key: 'others' }, ...rows(rest, 'rest')] : [];
  return [{ type: 'header', key: 'pinned' }, ...rows(pinned, 'pinned'), ...others];
};

export const notesKeyOf = (item: NotesListItem): string => (item.type === 'header' ? `header-${item.key}` : item.note.id);
export const notesTypeOf = (item: NotesListItem): string => item.type;

/**
 * A drop in the one reorderable list (flat indexes, section headers included) as a move within the dragged note's
 * section. A note is never moved into the other section: a drop past its section's edge lands on that edge (first or
 * last of its own section). Null when nothing moves (a header, or the same place).
 */
export const sectionMoveOf = (
  items: NotesListItem[],
  from: number,
  to: number,
): { section: NoteSection; from: number; to: number } | null => {
  const dragged = items[from];
  if (!dragged || dragged.type !== 'note') return null;
  const first = from - dragged.index;
  let count = 0;
  while (items[first + count]?.type === 'note' && (items[first + count] as NotesListNote).section === dragged.section) count += 1;
  const target = Math.min(Math.max(to, first), first + count - 1) - first;
  return target === dragged.index ? null : { section: dragged.section, from: dragged.index, to: target };
};
