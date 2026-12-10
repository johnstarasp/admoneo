import type { TFunction } from 'i18next';

import { MIN_POSITION_GAP } from './notes-constants';

export { DEFAULT_CATEGORIES } from './notes-constants';

export type NoteKind = 'text' | 'checklist';
export type CategoryColor =
  | 'grey'
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'teal'
  | 'blue'
  | 'indigo'
  | 'purple'
  | 'pink'
  | 'brown'
  | 'slate';
export type DefaultCategoryKey = 'general' | 'groceries' | 'personal' | 'work' | 'ideas';
/** An icon key; the UI maps keys to platform icons. */
export type CategoryIcon = string;

export type ChecklistItem = { id: string; text: string; done: boolean };

export type Note = {
  id: string;
  kind: NoteKind;
  title: string;
  body: string;
  items: ChecklistItem[];
  categoryId: string | null;
  pinned: boolean;
  archived: boolean;
  position: number;
  pinnedPosition: number | null;
  createdAt: number;
  /** The content clock: kind, title, body, items, category, archived (and the tombstone). */
  updatedAt: number;
  /** The My-order clock: `position` only. A reorder or renumber bumps this, never `updatedAt`. */
  positionUpdatedAt: number;
  /** The pin clock: `pinned` and `pinnedPosition`. */
  pinUpdatedAt: number;
  deletedAt: number | null;
  /** The normalized search key, stored with the note so a search need not rebuild it. */
  searchText: string;
};

export type NoteCategory = {
  id: string;
  name: string | null;
  defaultKey: DefaultCategoryKey | null;
  color: CategoryColor;
  icon: CategoryIcon;
  position: number;
  createdAt: number;
  /** The content clock: name, colour, icon (and the tombstone). */
  updatedAt: number;
  /** The order clock: `position` only. A reorder or renumber bumps this, never `updatedAt`. */
  positionUpdatedAt: number;
  deletedAt: number | null;
};

export type NotesSort = 'manual' | 'newest' | 'oldest';
/** Ticked categories, "No category" and "Archived" combine; nothing ticked means every active note. */
export type NotesFilter = { categoryIds: string[]; noCategory: boolean; archived: boolean };

export const ALL_NOTES: NotesFilter = { categoryIds: [], noCategory: false, archived: false };

export const isAllNotes = (f: NotesFilter): boolean => f.categoryIds.length === 0 && !f.noCategory && !f.archived;

export const toggleCategory = (f: NotesFilter, id: string): NotesFilter => ({
  ...f,
  categoryIds: f.categoryIds.includes(id) ? f.categoryIds.filter((x) => x !== id) : [...f.categoryIds, id],
});

export const toggleNoCategory = (f: NotesFilter): NotesFilter => ({ ...f, noCategory: !f.noCategory });

export const toggleArchived = (f: NotesFilter): NotesFilter => ({ ...f, archived: !f.archived });

/** The filter without category ids that are no longer valid (the same object when nothing changed). */
export const prunedFilter = (f: NotesFilter, validIds: ReadonlySet<string>): NotesFilter =>
  f.categoryIds.every((id) => validIds.has(id)) ? f : { ...f, categoryIds: f.categoryIds.filter((id) => validIds.has(id)) };

/** The category a new note starts in: the one ticked category, when it is the only choice. */
export const categoryForNewNote = (f: NotesFilter): string | null =>
  f.categoryIds.length === 1 && !f.noCategory ? f.categoryIds[0] : null;

type Searchable = Pick<Note, 'title' | 'body' | 'items'>;
type SearchableNote = Searchable & { searchText?: string };

/** Case-, diacritic- and final-sigma-insensitive search key. */
export const normalizeForSearch = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ');

export const searchTextOf = (note: Searchable): string =>
  normalizeForSearch([note.title, note.body, ...note.items.map((i) => i.text)].join(' '));

const words = (s: string): string[] => s.split(/\s+/).filter(Boolean);

/** Every query word must appear somewhere in the note, also in the middle of a word ("mail" finds "email"). */
const matchesQuery = (note: SearchableNote, queryWords: string[]): boolean => {
  if (queryWords.length === 0) return true;
  const text = note.searchText ?? searchTextOf(note);
  return queryWords.every((q) => text.includes(q));
};

const matchesFilter = (n: Note, filter: NotesFilter, valid: ReadonlySet<string>): boolean => {
  if (n.archived !== filter.archived) return false;
  if (filter.categoryIds.length === 0 && !filter.noCategory) return true;
  const hasNoCategory = n.categoryId === null || !valid.has(n.categoryId);
  return (n.categoryId !== null && filter.categoryIds.includes(n.categoryId)) || (filter.noCategory && hasNoCategory);
};

const byId = (a: Note, b: Note): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

const comparatorFor = (sort: NotesSort) => (a: Note, b: Note) => {
  const d =
    sort === 'manual' ? a.position - b.position : sort === 'newest' ? b.createdAt - a.createdAt : a.createdAt - b.createdAt;
  return d !== 0 ? d : byId(a, b);
};

/**
 * The Notes list's two sections. Pinned holds every pinned note that matches the search, whatever categories the
 * filter picks (pinned notes always stay on top), and none under the Archived filter. The rest follow the filter.
 */
export const arrangeNotes = (
  notes: Note[],
  opts: { sort: NotesSort; filter: NotesFilter; query: string; validCategoryIds: ReadonlySet<string> },
): { pinned: Note[]; rest: Note[] } => {
  const queryWords = words(normalizeForSearch(opts.query));
  const live = notes.filter((n) => n.deletedAt === null && matchesQuery(n, queryWords));
  const isPinned = (n: Note) => n.pinned && !n.archived;
  const pinned = opts.filter.archived
    ? []
    : live.filter(isPinned).sort((a, b) => {
        const d = (a.pinnedPosition ?? 0) - (b.pinnedPosition ?? 0);
        return d !== 0 ? d : byId(a, b);
      });
  const rest = live
    .filter((n) => !isPinned(n) && matchesFilter(n, opts.filter, opts.validCategoryIds))
    .sort(comparatorFor(opts.sort));
  return { pinned, rest };
};

/** A position that sorts between two neighbours (either may be absent). */
export const positionBetween = (before: number | null, after: number | null): number => {
  if (before === null && after === null) return 1;
  if (before === null) return (after as number) - 1;
  if (after === null) return before + 1;
  return (before + after) / 2;
};

/** True when any two adjacent positions are too close to bisect again. */
export const needsRenumber = (positions: number[]): boolean => {
  const sorted = [...positions].sort((a, b) => a - b);
  return sorted.some((p, i) => i > 0 && p - sorted[i - 1] < MIN_POSITION_GAP);
};

const bodyLines = (body: string): string[] =>
  body
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

export const displayTitle = (note: Searchable): string => {
  const title = note.title.trim();
  if (title) return title;
  const line = bodyLines(note.body)[0];
  if (line) return line;
  return note.items.map((i) => i.text.trim()).find(Boolean) ?? '';
};

/** True when nothing is written: no title, no body and no item text. */
export const isEmptyNote = (note: Searchable): boolean =>
  !note.title.trim() && !note.body.trim() && note.items.every((i) => !i.text.trim());

/** Non-blank items, counted against those ticked. */
export const checklistProgress = (items: ChecklistItem[]): { done: number; total: number } => {
  const filled = items.filter((i) => i.text.trim());
  return { done: filled.filter((i) => i.done).length, total: filled.length };
};

/**
 * One line of context under the title. A checklist shows its open items; a text note shows the first
 * body line not used as the title, else the first item.
 */
export const previewLine = (note: Searchable & { kind?: NoteKind }): string => {
  if (note.kind === 'checklist') {
    return note.items
      .filter((i) => !i.done)
      .map((i) => i.text.trim())
      .filter(Boolean)
      .join(', ');
  }
  const lines = bodyLines(note.body);
  const line = note.title.trim() ? lines[0] : lines[1];
  if (line) return line;
  const items = note.items.map((i) => i.text.trim()).filter(Boolean);
  return (note.title.trim() || lines.length ? items[0] : items[1]) ?? '';
};

export const categoryDisplayName = (c: NoteCategory, t: TFunction): string => {
  if (c.name !== null) return c.name;
  return c.defaultKey ? t(`categories.defaults.${c.defaultKey}`) : '';
};
