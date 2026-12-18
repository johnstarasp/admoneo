import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { updateSettings, useSettings } from '@/data/settings';
import { useLiveQuery } from '@/data/use-live-query';
import { useHiddenIds } from '@/features/shared/selection/undo-store';
import {
  ALL_NOTES,
  arrangeNotes,
  categoryForNewNote,
  prunedFilter,
  toggleArchived,
  toggleCategory,
  toggleNoCategory,
  type Note,
  type NoteCategory,
  type NotesFilter,
  type NotesSort,
} from '@/domain/notes';
import { analytics } from '@/services/analytics';
import { useServices } from '@/services/app-services';
import type { NoteSection } from '@/services/note-service';
import { telemetry } from '@/services/telemetry';

import { moveAnchors } from './move-anchors';
import type { NoteActionHandlers } from './note-menu';
import { openNewNote, openNewReminderFromNote, openNote } from './notes-navigation';

export type NotesViewModel = {
  pinned: Note[];
  rest: Note[];
  /** Live categories in their display order. */
  categories: NoteCategory[];
  sort: NotesSort;
  setSort: (sort: NotesSort) => void;
  sortSheetOpen: boolean;
  openSortSheet: () => void;
  closeSortSheet: () => void;
  /** A pick in the sort sheet: sets the sort and closes the sheet. */
  chooseSort: (sort: NotesSort) => void;
  filter: NotesFilter;
  filterSheetOpen: boolean;
  openFilterSheet: () => void;
  closeFilterSheet: () => void;
  toggleFilterCategory: (id: string) => void;
  toggleFilterNoCategory: () => void;
  toggleFilterArchived: () => void;
  clearFilter: () => void;
  /** The category a new note starts in (the one ticked category), or null. */
  newNoteCategoryId: string | null;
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
  /** The "No category" row: some live note has no (valid) category, or it is the active filter. */
  showNoneFilter: boolean;
  /** Drag to reorder: only in My order, and not while searching. */
  canDrag: boolean;
  /** A drop in a section's visible list. Shows the new order at once, then persists it. Stable identity. */
  onMove: (section: NoteSection, fromIndex: number, toIndex: number) => void;
  /** Move up (-1) or down (+1) one place within its section (the rows' accessibility actions). Stable identity. */
  onMoveStep: (section: NoteSection, id: string, step: -1 | 1) => void;
  openNote: (id: string) => void;
  /** Notes with an upcoming reminder, by id. */
  upcomingNoteIds: ReadonlySet<string>;
  /** Opens a new text note, stored only when Save is pressed, in `newNoteCategoryId`. */
  addNote: () => void;
  /** Pin / Unpin, Make reminder, Archive / Unarchive, Delete (asks first): a row's swipe, menu and accessibility actions. Stable identity. */
  /** Everything but Select, which the screen adds. */
  noteActions: Omit<NoteActionHandlers, 'onSelect'>;
};

type Loaded = { notes: Note[]; categories: NoteCategory[] };
const EMPTY: Loaded = { notes: [], categories: [] };
const NO_IDS: ReadonlySet<string> = new Set();

/** A section's order as just dropped (visible list) and as it will be stored (full order), by note id. */
type SectionOrder = { visible: string[]; full: string[] };
/** The optimistic order, valid only for the query result it was made from: the next result replaces it. */
type Optimistic = { base: Loaded | undefined; pinned?: SectionOrder; rest?: SectionOrder };

/** `notes` in the order of `ids`; notes not listed keep their relative order after the listed ones. */
const inOrder = (notes: Note[], ids: string[] | undefined): Note[] => {
  if (!ids) return notes;
  const rank = new Map(ids.map((id, i) => [id, i]));
  const at = (n: Note) => rank.get(n.id) ?? Number.MAX_SAFE_INTEGER;
  return notes
    .map((n, i) => ({ n, i }))
    .sort((a, b) => at(a.n) - at(b.n) || a.i - b.i)
    .map(({ n }) => n);
};

/** `ids` with `id` moved to sit right after `beforeId` / right before `afterId`. */
const placeId = (ids: string[], id: string, beforeId: string | null, afterId: string | null): string[] => {
  const rest = ids.filter((x) => x !== id);
  const at = afterId !== null ? rest.indexOf(afterId) : beforeId !== null ? rest.indexOf(beforeId) + 1 : 0;
  rest.splice(at < 0 ? rest.length : at, 0, id);
  return rest;
};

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
  const { notes: service, service: reminders } = useServices();
  const { notesSort: sort, notesTipDismissed } = useSettings();
  const [chosenFilter, setChosenFilter] = useState<NotesFilter>(ALL_NOTES);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [sortSheetOpen, setSortSheetOpen] = useState(false);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    const [notes, categories] = await Promise.all([service.listNotes(), service.listCategories()]);
    return { notes, categories };
  }, [service]);
  const { data, error } = useLiveQuery(load);
  const loadUpcoming = useCallback(() => reminders.loadNoteIdsWithUpcoming(), [reminders]);
  const { data: upcomingNoteIds = NO_IDS } = useLiveQuery(loadUpcoming);
  const isLoaded = data !== undefined || error !== null;
  const { notes: stored, categories: allCategories } = data ?? EMPTY;
  // Notes a pending delete hides stay out until it commits (or come back on Undo).
  const hidden = useHiddenIds();
  const notes = useMemo(() => (hidden.size === 0 ? stored : stored.filter((n) => !hidden.has(n.id))), [stored, hidden]);

  const categories = useMemo(
    () => allCategories.filter((c) => c.deletedAt === null).sort((a, b) => a.position - b.position),
    [allCategories],
  );
  const validIds = useMemo(() => new Set(categories.map((c) => c.id)), [categories]);
  // A category that was deleted meanwhile is dropped from the filter.
  const filter = data ? prunedFilter(chosenFilter, validIds) : chosenFilter;

  const arranged = useMemo(
    () => arrangeNotes(notes, { sort, filter, query, validCategoryIds: validIds }),
    [notes, sort, filter, query, validIds],
  );
  // A drop shows its new order at once; the next query result (with the move stored) takes over.
  const [optimisticState, setOptimistic] = useState<Optimistic | null>(null);
  const optimistic = optimisticState && optimisticState.base === data ? optimisticState : null;
  const pinned = useMemo(() => inOrder(arranged.pinned, optimistic?.pinned?.visible), [arranged.pinned, optimistic]);
  const rest = useMemo(() => inOrder(arranged.rest, optimistic?.rest?.visible), [arranged.rest, optimistic]);

  const hasNotes = notes.length > 0;
  const showNoneFilter =
    filter.noCategory ||
    notes.some((n) => !n.archived && n.deletedAt === null && (n.categoryId === null || !validIds.has(n.categoryId)));
  const canDrag = sort === 'manual' && query.trim() === '' && !filter.archived;

  const openFilterSheet = useCallback(() => setFilterSheetOpen(true), []);
  const closeFilterSheet = useCallback(() => setFilterSheetOpen(false), []);
  const toggleFilterCategory = useCallback((id: string) => setChosenFilter((f) => toggleCategory(f, id)), []);
  const toggleFilterNoCategory = useCallback(() => setChosenFilter(toggleNoCategory), []);
  const toggleFilterArchived = useCallback(() => setChosenFilter(toggleArchived), []);
  const clearFilter = useCallback(() => setChosenFilter(ALL_NOTES), []);

  const setSort = useCallback((next: NotesSort) => updateSettings({ notesSort: next }), []);
  const openSortSheet = useCallback(() => setSortSheetOpen(true), []);
  const closeSortSheet = useCallback(() => setSortSheetOpen(false), []);
  const chooseSort = useCallback(
    (next: NotesSort) => {
      setSortSheetOpen(false);
      setSort(next);
    },
    [setSort],
  );
  const dismissTip = useCallback(() => updateSettings({ notesTipDismissed: true }), []);

  const move = (section: NoteSection, fromIndex: number, toIndex: number) => {
    const visible = section === 'pinned' ? pinned : rest;
    const byId = new Map(notes.map((n) => [n.id, n]));
    // After a quick earlier drop, anchor on the order the user sees, not the stale stored one.
    const pending = optimistic?.[section]?.full;
    const full = pending ? pending.flatMap((id) => byId.get(id) ?? []) : fullOrder(notes, section);
    const anchors = moveAnchors(full, visible, fromIndex, toIndex);
    if (!anchors) return;
    const ids = visible.map((n) => n.id);
    ids.splice(toIndex, 0, ...ids.splice(fromIndex, 1));
    const order: SectionOrder = {
      visible: ids,
      full: placeId(
        full.map((n) => n.id),
        anchors.id,
        anchors.beforeId,
        anchors.afterId,
      ),
    };
    setOptimistic({ ...optimistic, base: data, [section]: order });
    service.move(anchors.id, section, anchors.beforeId, anchors.afterId).catch(report('notes.move'));
    analytics.event('notes_reordered');
  };
  const moveStep = (section: NoteSection, id: string, step: -1 | 1) => {
    const from = (section === 'pinned' ? pinned : rest).findIndex((n) => n.id === id);
    if (from >= 0) move(section, from, from + step);
  };
  // Stable handlers for the memoized rows, always running the latest render's logic.
  const latest = useRef({ move, moveStep });
  useEffect(() => {
    latest.current = { move, moveStep };
  });
  const onMove = useCallback(
    (section: NoteSection, fromIndex: number, toIndex: number) => latest.current.move(section, fromIndex, toIndex),
    [],
  );
  const onMoveStep = useCallback(
    (section: NoteSection, id: string, step: -1 | 1) => latest.current.moveStep(section, id, step),
    [],
  );

  const newNoteCategoryId = categoryForNewNote(filter);
  const addNote = useCallback(() => openNewNote(newNoteCategoryId), [newNoteCategoryId]);

  const noteActions = useMemo<Omit<NoteActionHandlers, 'onSelect'>>(
    () => ({
      onTogglePin: (note) => {
        service.pin(note.id, !note.pinned).catch(report('notes.pin'));
        if (!note.pinned) analytics.event('note_pinned');
      },
      onMakeReminder: (note) => openNewReminderFromNote(note.id),
      onToggleArchive: (note) => {
        service.archive(note.id, !note.archived).catch(report('notes.archive'));
        if (!note.archived) analytics.event('note_archived');
      },
      // Deletes at once: the Notes screen confirms first.
      onDelete: (note) => {
        service.remove(note.id).catch(report('notes.remove'));
      },
    }),
    [service],
  );

  return {
    pinned,
    rest,
    categories,
    sort,
    setSort,
    sortSheetOpen,
    openSortSheet,
    closeSortSheet,
    chooseSort,
    filter,
    filterSheetOpen,
    openFilterSheet,
    closeFilterSheet,
    toggleFilterCategory,
    toggleFilterNoCategory,
    toggleFilterArchived,
    clearFilter,
    newNoteCategoryId,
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
    onMoveStep,
    openNote,
    upcomingNoteIds,
    addNote,
    noteActions,
  };
};
