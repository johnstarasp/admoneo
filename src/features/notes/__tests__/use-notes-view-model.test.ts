import { act, renderHook, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { ActionSheetIOS, Alert } from 'react-native';

import { notifyChanged } from '@/data/changes';
import { getSettings, updateSettings } from '@/data/settings';
import { ALL_NOTES, type Note, type NoteCategory } from '@/domain/notes';
import { initI18n } from '@/i18n';
import { loggedEvents } from '@test/support/analytics-guard';
import { makeCategory, makeNote } from '@test/support/fixtures';

import { useNotesViewModel } from '../use-notes-view-model';

const mockNotes = {
  listNotes: jest.fn<Promise<Note[]>, []>(),
  listCategories: jest.fn<Promise<NoteCategory[]>, []>(),
  createWith: jest.fn(),
  move: jest.fn(() => Promise.resolve()),
  pin: jest.fn(() => Promise.resolve()),
  archive: jest.fn(() => Promise.resolve()),
  remove: jest.fn(() => Promise.resolve()),
};
const mockReminders = { loadNoteIdsWithUpcoming: jest.fn<Promise<Set<string>>, []>() };
jest.mock('@/services/app-services', () => ({ useServices: () => ({ notes: mockNotes, service: mockReminders }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const work = makeCategory({ id: 'work', name: 'Work', color: 'orange', position: 1 });
const home = makeCategory({ id: 'home', name: 'Home', color: 'green', position: 2 });

const NOTES: Note[] = [
  makeNote({ id: 'h0', title: 'Paint fence', categoryId: 'home', position: 1, createdAt: 30 }),
  makeNote({ id: 'w1', title: 'Report', categoryId: 'work', position: 2, createdAt: 10 }),
  makeNote({ id: 'h1', title: 'Garden', categoryId: 'home', position: 3, createdAt: 40 }),
  makeNote({ id: 'w2', title: 'Budget', categoryId: 'work', position: 4, createdAt: 20 }),
  makeNote({ id: 'a1', title: 'Old', archived: true, position: 5, createdAt: 5 }),
];

const ids = (notes: Note[]) => notes.map((n) => n.id);

const loaded = async () => {
  const hook = await renderHook(() => useNotesViewModel());
  await waitFor(() => expect(hook.result.current.isLoaded).toBe(true));
  return hook;
};

describe('useNotesViewModel', () => {
  beforeAll(() => initI18n('en'));

  beforeEach(() => {
    jest.clearAllMocks();
    mockNotes.move.mockImplementation(() => Promise.resolve());
    updateSettings({ notesSort: 'manual', notesTipDismissed: false });
    mockNotes.listNotes.mockResolvedValue(NOTES);
    mockReminders.loadNoteIdsWithUpcoming.mockResolvedValue(new Set(['w1']));
    mockNotes.listCategories.mockResolvedValue([work, home]);
  });

  it('defaults to my order with drag on', async () => {
    const { result } = await loaded();
    expect(result.current.sort).toBe('manual');
    expect(result.current.canDrag).toBe(true);
    expect(ids(result.current.rest)).toEqual(['h0', 'w1', 'h1', 'w2']);
    expect(ids(result.current.pinned)).toEqual([]);
    expect(result.current.categories.map((c) => c.id)).toEqual(['work', 'home']);
  });

  it('turns drag off while searching', async () => {
    const { result } = await loaded();
    await act(async () => result.current.setQuery('garden'));
    expect(result.current.canDrag).toBe(false);
    expect(ids(result.current.rest)).toEqual(['h1']);
    await act(async () => result.current.setQuery(''));
    expect(result.current.canDrag).toBe(true);
  });

  it('turns drag off under the Archived filter', async () => {
    const { result } = await loaded();
    await act(async () => result.current.toggleFilterArchived());
    expect(result.current.canDrag).toBe(false);
    await act(async () => result.current.clearFilter());
    expect(result.current.canDrag).toBe(true);
  });

  it('the sort sheet opens, and a pick sets the sort and closes it', async () => {
    const { result } = await loaded();
    expect(result.current.sortSheetOpen).toBe(false);
    await act(async () => result.current.openSortSheet());
    expect(result.current.sortSheetOpen).toBe(true);
    await act(async () => result.current.chooseSort('oldest'));
    expect(result.current.sortSheetOpen).toBe(false);
    expect(getSettings().notesSort).toBe('oldest');
    await act(async () => result.current.openSortSheet());
    await act(async () => result.current.closeSortSheet());
    expect(result.current.sortSheetOpen).toBe(false);
    expect(getSettings().notesSort).toBe('oldest');
  });

  it('sorts newest first by createdAt and persists the choice (drag off)', async () => {
    const { result } = await loaded();
    await act(async () => result.current.setSort('newest'));
    expect(result.current.sort).toBe('newest');
    expect(result.current.canDrag).toBe(false);
    expect(ids(result.current.rest)).toEqual(['h1', 'h0', 'w2', 'w1']);
    expect(getSettings().notesSort).toBe('newest');
    await act(async () => result.current.setSort('oldest'));
    expect(ids(result.current.rest)).toEqual(['w1', 'w2', 'h0', 'h1']);
  });

  it('shows only archived notes under the Archived filter', async () => {
    const { result } = await loaded();
    await act(async () => result.current.toggleFilterArchived());
    expect(ids(result.current.rest)).toEqual(['a1']);
    expect(ids(result.current.pinned)).toEqual([]);
  });

  it('shows the No category chip only when some live note has none', async () => {
    const { result } = await loaded();
    // a1 has no category but is archived.
    expect(result.current.showNoneFilter).toBe(false);
    mockNotes.listNotes.mockResolvedValue([...NOTES, makeNote({ id: 'x', position: 9 })]);
    const second = await loaded();
    expect(second.result.current.showNoneFilter).toBe(true);
  });

  it('drops a ticked category that disappears', async () => {
    const { result } = await loaded();
    await act(async () => result.current.toggleFilterCategory('gone'));
    expect(result.current.filter).toEqual(ALL_NOTES);
    expect(ids(result.current.rest)).toEqual(['h0', 'w1', 'h1', 'w2']);
  });

  it('combines several ticked categories, and No category / Archived with them', async () => {
    mockNotes.listNotes.mockResolvedValue([...NOTES, makeNote({ id: 'x', position: 9 })]);
    const { result } = await loaded();
    await act(async () => result.current.toggleFilterCategory('work'));
    await act(async () => result.current.toggleFilterCategory('home'));
    expect(ids(result.current.rest)).toEqual(['h0', 'w1', 'h1', 'w2']);
    await act(async () => result.current.toggleFilterNoCategory());
    expect(ids(result.current.rest)).toEqual(['h0', 'w1', 'h1', 'w2', 'x']);
    await act(async () => result.current.toggleFilterCategory('home'));
    await act(async () => result.current.toggleFilterCategory('work'));
    await act(async () => result.current.toggleFilterArchived());
    expect(ids(result.current.rest)).toEqual(['a1']);
    expect(result.current.canDrag).toBe(false);
  });

  it('opens and closes the filter sheet', async () => {
    const { result } = await loaded();
    expect(result.current.filterSheetOpen).toBe(false);
    await act(async () => result.current.openFilterSheet());
    expect(result.current.filterSheetOpen).toBe(true);
    await act(async () => result.current.closeFilterSheet());
    expect(result.current.filterSheetOpen).toBe(false);
  });

  it('starts a new note in the one ticked category only', async () => {
    const { result } = await loaded();
    expect(result.current.newNoteCategoryId).toBeNull();
    await act(async () => result.current.toggleFilterCategory('work'));
    expect(result.current.newNoteCategoryId).toBe('work');
    await act(async () => result.current.toggleFilterCategory('home'));
    expect(result.current.newNoteCategoryId).toBeNull();
  });

  it('shows the tip once a note exists, until it is dismissed (persisted)', async () => {
    mockNotes.listNotes.mockResolvedValue([]);
    const empty = await loaded();
    expect(empty.result.current.showTip).toBe(false);
    expect(empty.result.current.isEmpty).toBe(true);
    expect(empty.result.current.hasNotes).toBe(false);

    mockNotes.listNotes.mockResolvedValue(NOTES);
    const { result } = await loaded();
    expect(result.current.showTip).toBe(true);
    await act(async () => result.current.dismissTip());
    expect(result.current.showTip).toBe(false);
    expect(getSettings().notesTipDismissed).toBe(true);
  });

  it('with the Work filter, moving the 2nd visible note to 1st anchors on the full order', async () => {
    const { result } = await loaded();
    await act(async () => result.current.toggleFilterCategory('work'));
    expect(ids(result.current.rest)).toEqual(['w1', 'w2']);
    await act(async () => result.current.onMove('rest', 1, 0));
    // w2 lands directly above w1: between h0 (hidden, above w1 in the full order) and w1.
    expect(mockNotes.move).toHaveBeenCalledWith('w2', 'rest', 'h0', 'w1');
    expect(loggedEvents()).toEqual([['notes_reordered', undefined]]);
  });

  it('moving a note to the visible bottom anchors below its visible neighbour in the full order', async () => {
    const { result } = await loaded();
    await act(async () => result.current.toggleFilterCategory('work'));
    await act(async () => result.current.onMove('rest', 0, 1));
    // w1 lands directly below w2; the archived a1 follows w2 in the full position order.
    expect(mockNotes.move).toHaveBeenCalledWith('w1', 'rest', 'w2', 'a1');
  });

  it('moves pinned notes within the pinned section', async () => {
    mockNotes.listNotes.mockResolvedValue([
      makeNote({ id: 'p1', pinned: true, pinnedPosition: 1, position: 1 }),
      makeNote({ id: 'p2', pinned: true, pinnedPosition: 2, position: 2 }),
      makeNote({ id: 'p3', pinned: true, pinnedPosition: 3, position: 3 }),
    ]);
    const { result } = await loaded();
    expect(ids(result.current.pinned)).toEqual(['p1', 'p2', 'p3']);
    await act(async () => result.current.onMove('pinned', 2, 0));
    expect(mockNotes.move).toHaveBeenCalledWith('p3', 'pinned', null, 'p1');
  });

  it('keeps every pinned note on top under a category filter, and reorders them there', async () => {
    mockNotes.listNotes.mockResolvedValue([
      makeNote({ id: 'p1', pinned: true, pinnedPosition: 1, categoryId: 'home' }),
      makeNote({ id: 'p2', pinned: true, pinnedPosition: 2 }),
      makeNote({ id: 'w1', categoryId: 'work', position: 1 }),
      makeNote({ id: 'h1', categoryId: 'home', position: 2 }),
    ]);
    const { result } = await loaded();
    await act(async () => result.current.toggleFilterCategory('work'));
    expect(ids(result.current.pinned)).toEqual(['p1', 'p2']);
    expect(ids(result.current.rest)).toEqual(['w1']);
    expect(result.current.canDrag).toBe(true);
    await act(async () => result.current.onMove('pinned', 1, 0));
    expect(mockNotes.move).toHaveBeenCalledWith('p2', 'pinned', null, 'p1');
  });

  it('is not empty while pinned notes show, even when the filter leaves no other note', async () => {
    mockNotes.listNotes.mockResolvedValue([
      makeNote({ id: 'p1', pinned: true, pinnedPosition: 1, categoryId: 'home' }),
      makeNote({ id: 'h1', categoryId: 'home', position: 1 }),
    ]);
    const { result } = await loaded();
    await act(async () => result.current.toggleFilterCategory('work'));
    expect(ids(result.current.rest)).toEqual([]);
    expect(result.current.isEmpty).toBe(false);
  });

  describe('optimistic order', () => {
    const never = () => new Promise<void>(() => undefined);

    it('shows a drop at once, before the move is stored', async () => {
      mockNotes.move.mockImplementation(never);
      const { result } = await loaded();
      await act(async () => result.current.onMove('rest', 3, 0));
      expect(mockNotes.move).toHaveBeenCalledWith('w2', 'rest', null, 'h0');
      expect(ids(result.current.rest)).toEqual(['w2', 'h0', 'w1', 'h1']);
    });

    it('anchors a second quick drop on the order on screen, not the stored one', async () => {
      mockNotes.move.mockImplementation(never);
      const { result } = await loaded();
      await act(async () => result.current.onMove('rest', 3, 0));
      await act(async () => result.current.onMove('rest', 3, 1));
      expect(ids(result.current.rest)).toEqual(['w2', 'h1', 'h0', 'w1']);
      // Stored order still has nothing above h0; on screen w2 is.
      expect(mockNotes.move).toHaveBeenLastCalledWith('h1', 'rest', 'w2', 'h0');
    });

    it('gives way to the next query result', async () => {
      const { result } = await loaded();
      await act(async () => result.current.onMove('rest', 3, 0));
      mockNotes.listNotes.mockResolvedValue([
        makeNote({ id: 'w1', position: 1 }),
        makeNote({ id: 'w2', position: 2 }),
      ]);
      await act(async () => notifyChanged());
      await waitFor(() => expect(ids(result.current.rest)).toEqual(['w1', 'w2']));
    });

    it('keeps onMove and onMoveStep stable across reloads', async () => {
      const { result } = await loaded();
      const { onMove, onMoveStep, openNote, noteActions } = result.current;
      await act(async () => result.current.onMove('rest', 1, 0));
      mockNotes.listNotes.mockResolvedValue([...NOTES]);
      await act(async () => notifyChanged());
      expect(result.current.onMove).toBe(onMove);
      expect(result.current.onMoveStep).toBe(onMoveStep);
      expect(result.current.openNote).toBe(openNote);
      expect(result.current.noteActions).toBe(noteActions);
    });
  });

  it('moves one step within the section, never past its ends', async () => {
    const { result } = await loaded();
    await act(async () => result.current.onMoveStep('rest', 'w1', -1));
    expect(mockNotes.move).toHaveBeenCalledWith('w1', 'rest', null, 'h0');
    mockNotes.move.mockClear();
    await act(async () => result.current.onMoveStep('rest', 'w1', -1)); // now first on screen
    await act(async () => result.current.onMoveStep('rest', 'w2', 1)); // last
    expect(mockNotes.move).not.toHaveBeenCalled();
  });

  it('ignores a move to the same place', async () => {
    const { result } = await loaded();
    await act(async () => result.current.onMove('rest', 1, 1));
    expect(mockNotes.move).not.toHaveBeenCalled();
  });

  describe('add note', () => {
    it('opens a new, unsaved text note at once: no chooser, nothing created, nothing logged yet', async () => {
      const sheet = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation(() => undefined);
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
      const { result } = await loaded();
      await act(async () => result.current.addNote());
      expect(sheet).not.toHaveBeenCalled();
      expect(alert).not.toHaveBeenCalled();
      expect(mockNotes.createWith).not.toHaveBeenCalled();
      expect(router.push).toHaveBeenCalledWith({ pathname: '/note/new', params: {} });
      expect(loggedEvents()).toEqual([]);
    });

    it('passes the category of the one ticked category filter', async () => {
      const { result } = await loaded();
      await act(async () => result.current.toggleFilterCategory('work'));
      await act(async () => result.current.addNote());
      expect(router.push).toHaveBeenCalledWith({ pathname: '/note/new', params: { categoryId: 'work' } });
    });
  });

  it('exposes the notes with an upcoming reminder', async () => {
    const { result } = await loaded();
    await waitFor(() => expect(result.current.upcomingNoteIds.has('w1')).toBe(true));
    expect(result.current.upcomingNoteIds.has('h0')).toBe(false);
  });

  it('opens a note', async () => {
    const { result } = await loaded();
    result.current.openNote('w1');
    expect(router.push).toHaveBeenCalledWith({ pathname: '/note/[id]', params: { id: 'w1' } });
  });

  describe('note actions (swipe, actions sheet, accessibility)', () => {
    it('pins and unpins, logging only a pin', async () => {
      const { result } = await loaded();
      await act(async () => result.current.noteActions.onTogglePin(NOTES[1]));
      expect(mockNotes.pin).toHaveBeenCalledWith('w1', true);
      await act(async () => result.current.noteActions.onTogglePin(makeNote({ id: 'p', pinned: true, pinnedPosition: 1 })));
      expect(mockNotes.pin).toHaveBeenCalledWith('p', false);
      expect(loggedEvents()).toEqual([['note_pinned', undefined]]);
    });

    it('archives and unarchives, logging only an archive', async () => {
      const { result } = await loaded();
      await act(async () => result.current.noteActions.onToggleArchive(NOTES[0]));
      expect(mockNotes.archive).toHaveBeenCalledWith('h0', true);
      await act(async () => result.current.noteActions.onToggleArchive(NOTES[4]));
      expect(mockNotes.archive).toHaveBeenCalledWith('a1', false);
      expect(loggedEvents()).toEqual([['note_archived', undefined]]);
    });

    it('Make reminder opens a new reminder linked to the note', async () => {
      const { result } = await loaded();
      result.current.noteActions.onMakeReminder(NOTES[1]);
      expect(router.push).toHaveBeenCalledWith({ pathname: '/reminder/new', params: { noteId: 'w1' } });
    });

    it('deletes (the screen confirms first)', async () => {
      const { result } = await loaded();
      await act(async () => result.current.noteActions.onDelete(NOTES[1]));
      expect(mockNotes.remove).toHaveBeenCalledWith('w1');
    });
  });
});
