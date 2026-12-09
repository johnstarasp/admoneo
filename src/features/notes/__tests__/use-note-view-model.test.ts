import { act, renderHook, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import { notifyChanged } from '@/data/changes';
import type { Note, NoteCategory } from '@/domain/notes';
import { initI18n } from '@/i18n';
import { loggedEvents } from '@test/support/analytics-guard';
import { makeCategory, makeNote } from '@test/support/fixtures';

import { useNoteViewModel } from '../use-note-view-model';

const mockNotes = {
  listNotes: jest.fn<Promise<Note[]>, []>(),
  listCategories: jest.fn<Promise<NoteCategory[]>, []>(),
  save: jest.fn(() => Promise.resolve()),
  deleteIfEmpty: jest.fn(() => Promise.resolve(true)),
  pin: jest.fn(() => Promise.resolve()),
  archive: jest.fn(() => Promise.resolve()),
  remove: jest.fn(() => Promise.resolve()),
};
jest.mock('@/services/app-services', () => ({ useServices: () => ({ notes: mockNotes }) }));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() } }));

const work = makeCategory({ id: 'work', name: 'Work', position: 2 });
const home = makeCategory({ id: 'home', name: 'Home', position: 1 });
const gone = makeCategory({ id: 'gone', name: 'Gone', deletedAt: 5 });

const fresh = makeNote({ id: 'n1', title: '', body: '' });
const existing = makeNote({ id: 'n2', title: 'Groceries', body: 'Milk', categoryId: 'work' });

const loaded = async (id: string) => {
  const hook = await renderHook(() => useNoteViewModel(id));
  await waitFor(() => expect(hook.result.current.status).not.toBe('loading'));
  return hook;
};

/** Presses the alert button with this text in the latest native alert. */
const pressAlertButton = async (text: string) => {
  const buttons = (jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] ?? []) as { text?: string; onPress?: () => void }[];
  await act(async () => buttons.find((b) => b.text === text)?.onPress?.());
};

describe('useNoteViewModel', () => {
  beforeAll(() => initI18n('en'));

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockNotes.listNotes.mockResolvedValue([fresh, existing]);
    mockNotes.listCategories.mockResolvedValue([work, home, gone]);
  });

  it('loads the note into its fields; a blank note is new', async () => {
    const a = await loaded('n1');
    expect(a.result.current.status).toBe('ready');
    expect(a.result.current.isNew).toBe(true);
    const b = await loaded('n2');
    expect(b.result.current.isNew).toBe(false);
    expect(b.result.current.title).toBe('Groceries');
    expect(b.result.current.body).toBe('Milk');
    expect(b.result.current.category?.id).toBe('work');
    // Live categories only, in their order.
    expect(b.result.current.categories.map((c) => c.id)).toEqual(['home', 'work']);
  });

  it('reports a note that does not exist', async () => {
    const { result } = await loaded('missing');
    expect(result.current.status).toBe('notFound');
  });

  it('leaving a brand-new note with no title and no body calls deleteIfEmpty', async () => {
    const { result } = await loaded('n1');
    await act(() => result.current.leave());
    expect(mockNotes.deleteIfEmpty).toHaveBeenCalledWith('n1');
    expect(mockNotes.save).not.toHaveBeenCalled();
  });

  it('saves the typed text before leaving, and checks for empty only once the save has finished', async () => {
    let finishSave: () => void = () => undefined;
    mockNotes.save.mockImplementationOnce(() => new Promise<void>((resolve) => (finishSave = resolve)));
    const { result } = await loaded('n1');
    await act(async () => result.current.setTitle('Milk'));
    let left: Promise<void> = Promise.resolve();
    await act(async () => {
      left = result.current.leave();
    });
    expect(mockNotes.save).toHaveBeenCalledWith('n1', { title: 'Milk', body: '' });
    expect(mockNotes.deleteIfEmpty).not.toHaveBeenCalled();
    await act(async () => {
      finishSave();
      await left;
    });
    expect(mockNotes.deleteIfEmpty).toHaveBeenCalledWith('n1');
  });

  it('does not drop the note on leaving when saving the typed text failed', async () => {
    mockNotes.save.mockRejectedValueOnce(new Error('disk full'));
    const { result } = await loaded('n1');
    await act(async () => result.current.setTitle('Milk'));
    await act(() => result.current.leave());
    expect(mockNotes.save).toHaveBeenCalledWith('n1', { title: 'Milk', body: '' });
    expect(mockNotes.deleteIfEmpty).not.toHaveBeenCalled();
  });

  it.each([
    ['leaving a blank note (deleteIfEmpty)', 'n1'],
    ['Delete', 'n2'],
  ])('keeps showing the note after %s removes it, while the screen slides away', async (_case, id) => {
    const { result } = await loaded(id);
    // The note disappears from the next query result, as after a tombstone and notifyChanged.
    mockNotes.listNotes.mockResolvedValue([]);
    if (id === 'n1') {
      mockNotes.deleteIfEmpty.mockImplementationOnce(async () => {
        notifyChanged();
        return true;
      });
      await act(() => result.current.leave());
    } else {
      mockNotes.remove.mockImplementationOnce(async () => notifyChanged());
      await act(async () => result.current.deleteNote());
      await pressAlertButton('Delete');
    }
    await waitFor(() => expect(mockNotes.listNotes).toHaveBeenCalledTimes(2));
    await act(async () => undefined);
    expect(result.current.status).toBe('ready');
    expect(result.current.title).toBe(id === 'n1' ? '' : 'Groceries');
  });

  it('Archive from the editor archives and pops back', async () => {
    const { result } = await loaded('n2');
    await act(() => result.current.toggleArchive());
    expect(mockNotes.archive).toHaveBeenCalledWith('n2', true);
    expect(router.back).toHaveBeenCalled();
    expect(loggedEvents()).toContainEqual(['note_archived', undefined]);
  });

  it('Unarchive stays in the editor', async () => {
    mockNotes.listNotes.mockResolvedValue([{ ...existing, archived: true }]);
    const { result } = await loaded('n2');
    expect(result.current.archived).toBe(true);
    await act(() => result.current.toggleArchive());
    expect(mockNotes.archive).toHaveBeenCalledWith('n2', false);
    expect(router.back).not.toHaveBeenCalled();
  });

  it('Pin pins and logs note_pinned', async () => {
    const { result } = await loaded('n2');
    await act(async () => result.current.togglePin());
    expect(mockNotes.pin).toHaveBeenCalledWith('n2', true);
    expect(loggedEvents()).toContainEqual(['note_pinned', undefined]);
  });

  it('Delete asks first, then removes and pops back', async () => {
    const { result } = await loaded('n2');
    await act(async () => result.current.deleteNote());
    expect(Alert.alert).toHaveBeenCalledWith('Delete note?', '“Groceries” will be deleted.', expect.any(Array));
    expect(mockNotes.remove).not.toHaveBeenCalled();
    await pressAlertButton('Delete');
    expect(mockNotes.remove).toHaveBeenCalledWith('n2');
    expect(router.back).toHaveBeenCalled();
  });

  it('Cancel on the delete confirm keeps the note', async () => {
    const { result } = await loaded('n2');
    await act(async () => result.current.deleteNote());
    await pressAlertButton('Cancel');
    expect(mockNotes.remove).not.toHaveBeenCalled();
    expect(router.back).not.toHaveBeenCalled();
  });

  it('choosing a category saves it at once', async () => {
    const { result } = await loaded('n2');
    await act(async () => result.current.setCategory('home'));
    expect(mockNotes.save).toHaveBeenCalledWith('n2', { categoryId: 'home' });
    await act(async () => result.current.setCategory(null));
    expect(mockNotes.save).toHaveBeenCalledWith('n2', { categoryId: null });
  });

  it('a deleted category reads as no category', async () => {
    mockNotes.listNotes.mockResolvedValue([{ ...existing, categoryId: 'gone' }]);
    const { result } = await loaded('n2');
    expect(result.current.category).toBeNull();
  });
});
