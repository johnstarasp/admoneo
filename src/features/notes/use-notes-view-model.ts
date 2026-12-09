import { useCallback, useMemo, useState } from 'react';

import { updateSettings, useSettings } from '@/data/settings';
import { useLiveQuery } from '@/data/use-live-query';
import { arrangeNotes, displayTitle, type Note, type NoteCategory, type NotesFilter, type NotesSort } from '@/domain/notes';
import { useT } from '@/i18n';
import { analytics } from '@/services/analytics';
import { useServices } from '@/services/app-services';
import type { NoteSection } from '@/services/note-service';
import { telemetry } from '@/services/telemetry';

import { moveAnchors } from './move-anchors';
import { confirmDeleteNote, showNoteActions } from './note-actions';
import { openNote } from './notes-navigation';

export type NotesViewModel = {
  pinned: Note[];
  rest: Note[];
  /** Live categories in their display order. */
  categories: NoteCategory[];
  sort: NotesSort;
  setSort: (sort: NotesSort) => void;
  filter: NotesFilter;
  setFilter: (filter: NotesFilter) => void;
  query: string;
  setQuery: (query: string) => void;
  /** "Press and hold a note…": once a note exists, until dismissed. */
  showTip: boolean;
  dismissTip: () => void;
  /** False until the first load resolves, so the empty state never flashes. */
  isLoaded: boolean;
  /** Loaded and nothing to show for the current filter / search. */
  isEmpty: boolean;
  /** Any note at all (archived included). */
  hasNotes: boolean;
  /** The "No category" chip: some live note has no (valid) category, or it is the active filter. */
  showNoneFilter: boolean;
  /** Drag to reorder: only in My order, and not while searching. */
  canDrag: boolean;
  onMove: (section: NoteSection, fromIndex: number, toIndex: number) => void;
  openNote: (id: string) => void;
  addNote: () => Promise<void>;
  onLongPress: (note: Note) => void;
};

const ALL: NotesFilter = { kind: 'all' };
const EMPTY: { notes: Note[]; categories: NoteCategory[] } = { notes: [], categories: [] };

const byPosition = (a: Note, b: Note) => a.position - b.position || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const byPinnedPosition = (a: Note, b: Note) =>
  (a.pinnedPosition ?? 0) - (b.pinnedPosition ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** A section's full order (every note, whatever the filter), as the service positions it. */
const fullOrder = (notes: Note[], section: NoteSection): Note[] =>
  section === 'pinned'
    ? notes.filter((n) => n.pinned && !n.archived && n.pinnedPosition !== null).sort(byPinnedPosition)
    : [...notes].sort(byPosition);

const report = (op: string) => (e: unknown) => telemetry.captureException(e, { op });

export const useNotesViewModel = (): NotesViewModel => {
  const { notes: service } = useServices();
  const t = useT();
  const { notesSort: sort, notesTipDismissed } = useSettings();
  const [chosenFilter, setFilter] = useState<NotesFilter>(ALL);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    const [notes, categories] = await Promise.all([service.listNotes(), service.listCategories()]);
    return { notes, categories };
  }, [service]);
  const { data, error } = useLiveQuery(load);
  const isLoaded = data !== undefined || error !== null;
  const { notes, categories: allCategories } = data ?? EMPTY;

  const categories = useMemo(
    () => allCategories.filter((c) => c.deletedAt === null).sort((a, b) => a.position - b.position),
    [allCategories],
  );
  const validIds = useMemo(() => new Set(categories.map((c) => c.id)), [categories]);
  // A category that was deleted meanwhile falls back to All.
  const filter = chosenFilter.kind === 'category' && data && !validIds.has(chosenFilter.id) ? ALL : chosenFilter;

  const { pinned, rest } = useMemo(
    () => arrangeNotes(notes, { sort, filter, query, validCategoryIds: validIds }),
    [notes, sort, filter, query, validIds],
  );

  const hasNotes = notes.length > 0;
  const showNoneFilter =
    filter.kind === 'none' ||
    notes.some((n) => !n.archived && n.deletedAt === null && (n.categoryId === null || !validIds.has(n.categoryId)));
  const canDrag = sort === 'manual' && query.trim() === '';

  const setSort = useCallback((next: NotesSort) => updateSettings({ notesSort: next }), []);
  const dismissTip = useCallback(() => updateSettings({ notesTipDismissed: true }), []);

  const onMove = useCallback(
    (section: NoteSection, fromIndex: number, toIndex: number) => {
      const anchors = moveAnchors(fullOrder(notes, section), section === 'pinned' ? pinned : rest, fromIndex, toIndex);
      if (!anchors) return;
      service.move(anchors.id, section, anchors.beforeId, anchors.afterId).catch(report('notes.move'));
      analytics.event('notes_reordered');
    },
    [notes, pinned, rest, service],
  );

  const addNote = useCallback(async () => {
    try {
      const note = await service.create('text');
      analytics.event('note_created', { kind: 'text' });
      openNote(note.id);
    } catch (e) {
      report('notes.create')(e);
    }
  }, [service]);

  const onLongPress = useCallback(
    (note: Note) => {
      const heading = displayTitle(note) || t('notes.untitled');
      showNoteActions(note, heading, t, {
        onTogglePin: () => {
          service.pin(note.id, !note.pinned).catch(report('notes.pin'));
          if (!note.pinned) analytics.event('note_pinned');
        },
        onToggleArchive: () => {
          service.archive(note.id, !note.archived).catch(report('notes.archive'));
          if (!note.archived) analytics.event('note_archived');
        },
        onDelete: () =>
          confirmDeleteNote(heading, t, () => {
            service.remove(note.id).catch(report('notes.remove'));
          }),
      });
    },
    [service, t],
  );

  return {
    pinned,
    rest,
    categories,
    sort,
    setSort,
    filter,
    setFilter,
    query,
    setQuery,
    showTip: isLoaded && hasNotes && !notesTipDismissed,
    dismissTip,
    isLoaded,
    isEmpty: isLoaded && pinned.length === 0 && rest.length === 0,
    hasNotes,
    showNoneFilter,
    canDrag,
    onMove,
    openNote,
    addNote,
    onLongPress,
  };
};
