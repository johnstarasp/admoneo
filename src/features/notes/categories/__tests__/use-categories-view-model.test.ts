import { act, renderHook, waitFor } from '@testing-library/react-native';

import type { NoteCategory } from '@/domain/notes';
import { initI18n } from '@/i18n';
import { makeCategory } from '@test/support/fixtures';

import { useCategoriesViewModel } from '../use-categories-view-model';

const mockNotes = {
  listCategories: jest.fn<Promise<NoteCategory[]>, []>(),
  moveCategory: jest.fn((..._args: unknown[]) => Promise.resolve()),
};
jest.mock('@/services/app-services', () => ({ useServices: () => ({ notes: mockNotes }) }));

const a = makeCategory({ id: 'a', name: 'A', position: 1 });
const b = makeCategory({ id: 'b', name: 'B', position: 2 });
const c = makeCategory({ id: 'c', name: 'C', position: 3 });
const gone = makeCategory({ id: 'gone', name: 'Gone', position: 4, deletedAt: 9 });

const loaded = async () => {
  const hook = await renderHook(() => useCategoriesViewModel());
  await waitFor(() => expect(hook.result.current.isLoaded).toBe(true));
  return hook;
};
const ids = (list: NoteCategory[]) => list.map((x) => x.id);

describe('useCategoriesViewModel', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => {
    jest.clearAllMocks();
    mockNotes.listCategories.mockResolvedValue([c, a, gone, b]);
  });

  it('lists live categories in position order', async () => {
    const { result } = await loaded();
    expect(ids(result.current.categories)).toEqual(['a', 'b', 'c']);
  });

  it('a drag calls moveCategory with the neighbours and shows the new order at once', async () => {
    const { result } = await loaded();
    await act(async () => result.current.onMove(0, 2));
    expect(mockNotes.moveCategory).toHaveBeenCalledWith('a', 'c', null);
    expect(ids(result.current.categories)).toEqual(['b', 'c', 'a']);
  });

  it('a drag to the top has no category above', async () => {
    const { result } = await loaded();
    await act(async () => result.current.onMove(2, 0));
    expect(mockNotes.moveCategory).toHaveBeenCalledWith('c', null, 'a');
  });

  it('a drag into the middle passes both neighbours', async () => {
    const { result } = await loaded();
    await act(async () => result.current.onMove(2, 1));
    expect(mockNotes.moveCategory).toHaveBeenCalledWith('c', 'a', 'b');
  });

  it('move up / down steps by one and ignores the ends', async () => {
    const { result } = await loaded();
    await act(async () => result.current.onMoveStep('b', -1));
    expect(mockNotes.moveCategory).toHaveBeenCalledWith('b', null, 'a');
    mockNotes.moveCategory.mockClear();
    await act(async () => result.current.onMoveStep('c', 1));
    expect(mockNotes.moveCategory).not.toHaveBeenCalled();
  });

  it('opens and closes the editor for a new or an existing category', async () => {
    const { result } = await loaded();
    expect(result.current.editor).toBeNull();
    await act(async () => result.current.openNew());
    expect(result.current.editor).toEqual({ kind: 'new' });
    await act(async () => result.current.closeEditor());
    expect(result.current.editor).toBeNull();
    await act(async () => result.current.openEdit('b'));
    expect(result.current.editor).toEqual({ kind: 'edit', category: b });
  });

  it('is empty once loaded with no categories', async () => {
    mockNotes.listCategories.mockResolvedValue([gone]);
    const { result } = await loaded();
    expect(result.current.categories).toEqual([]);
  });
});
