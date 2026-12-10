import { act, renderHook, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { notifyChanged } from '@/data/changes';
import { publishRemoteNoteChanges } from '@/data/remote-note-changes';
import type { Note, NoteCategory } from '@/domain/notes';
import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { makeCategory, makeNote } from '@test/support/fixtures';
import { pressPromptButton, shownPrompt } from '@test/support/prompts';

import { useNoteViewModel } from '../use-note-view-model';

let mockStored: Note[] = [];
const mockNotes = {
  getNote: jest.fn((id: string) => Promise.resolve(mockStored.find((n) => n.id === id && n.deletedAt === null) ?? null)),
  setKind: jest.fn(() => Promise.resolve<'ok' | 'tooLong'>('ok')),
  listCategories: jest.fn<Promise<NoteCategory[]>, []>(),
  save: jest.fn(() => Promise.resolve()),
  deleteIfEmpty: jest.fn(() => Promise.resolve(false)),
  pin: jest.fn(() => Promise.resolve()),
  archive: jest.fn(() => Promise.resolve()),
  remove: jest.fn(() => Promise.resolve()),
  createWith: jest.fn((input: Pick<Note, 'kind' | 'title' | 'body' | 'items' | 'categoryId'>) =>
    Promise.resolve(makeNote({ id: 'copy', ...input })),
  ),
};
jest.mock('@/services/app-services', () => ({ useServices: () => ({ notes: mockNotes }) }));
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useNavigation: () => ({ addListener: () => () => undefined }),
}));

const work = makeCategory({ id: 'work', name: 'Work' });
const note = makeNote({ id: 'n1', title: 'Groceries', body: 'Milk', categoryId: 'work' });

/** A pull on this device changed (or deleted) the stored note: the service notifies, then tells the editor. */
const remoteChange = async (next: Note | null, deleted = false) => {
  mockStored = next ? [next] : [];
  await act(async () => {
    notifyChanged();
    publishRemoteNoteChanges({ changed: ['n1'], deleted: deleted ? ['n1'] : [] });
  });
};

const open = async () => {
  const hook = await renderHook(() => useNoteViewModel({ mode: 'existing', id: 'n1' }));
  await waitFor(() => expect(hook.result.current.status).toBe('ready'));
  return hook;
};

describe('useNoteViewModel: changes from another device', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => {
    jest.clearAllMocks();
    mockStored = [note];
    mockNotes.listCategories.mockResolvedValue([work]);
  });

  it('takes a remote edit when nothing typed here is waiting to be saved, without writing it back', async () => {
    const { result } = await open();
    await remoteChange({ ...note, title: 'Groceries (iPad)', body: 'Milk\nBread', updatedAt: 9 });
    await waitFor(() => expect(result.current.body).toBe('Milk\nBread'));
    expect(result.current.title).toBe('Groceries (iPad)');
    await act(() => result.current.flush());
    expect(mockNotes.save).not.toHaveBeenCalled();
  });

  it('takes a remote change of kind too', async () => {
    const { result } = await open();
    const items = [{ id: 'i1', text: 'Milk', done: false }];
    await remoteChange({ ...note, kind: 'checklist', body: '', items, updatedAt: 9 });
    await waitFor(() => expect(result.current.kind).toBe('checklist'));
    expect(result.current.items).toEqual(items);
  });

  it('keeps unsaved typing over a remote edit (the later save wins)', async () => {
    const { result } = await open();
    await act(async () => result.current.setBody('Milk, eggs'));
    await remoteChange({ ...note, body: 'From iPad', updatedAt: 9 });
    expect(result.current.body).toBe('Milk, eggs');
    await act(() => result.current.flush());
    expect(mockNotes.save).toHaveBeenCalledWith('n1', { title: 'Groceries', body: 'Milk, eggs' });
  });

  it('a remote delete asks first; Keep a copy stores what is on screen as a new note and closes', async () => {
    const { result } = await open();
    await act(async () => result.current.setBody('Milk, eggs'));
    await remoteChange({ ...note, deletedAt: 9 }, true);
    expect(shownPrompt()).toMatchObject({ title: en.notes.remoteDeletedTitle, message: en.notes.remoteDeletedMessage });
    await pressPromptButton(en.notes.keepCopy);
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    expect(mockNotes.createWith).toHaveBeenCalledWith({
      kind: 'text',
      title: 'Groceries',
      body: 'Milk, eggs',
      items: [],
      categoryId: 'work',
    });
  });

  it('a remote delete: Discard just closes', async () => {
    await open();
    await remoteChange({ ...note, deletedAt: 9 }, true);
    await pressPromptButton(en.notes.discard);
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(mockNotes.createWith).not.toHaveBeenCalled();
  });

  it('ignores changes to other notes', async () => {
    const { result } = await open();
    await act(async () => publishRemoteNoteChanges({ changed: ['other'], deleted: ['other'] }));
    expect(shownPrompt()).toBeNull();
    expect(result.current.title).toBe('Groceries');
  });
});
