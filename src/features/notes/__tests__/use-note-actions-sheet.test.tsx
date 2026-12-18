import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { haptics } from '@/features/shared/haptics';
import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';
import { makeCategory, makeNote } from '@test/support/fixtures';

import type { NoteActionHandlers } from '../note-menu';
import { useNoteActionsSheet } from '../use-note-actions-sheet';

const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider preference="light">{children}</ThemeProvider>;
const categories = [makeCategory({ id: 'g', name: 'Groceries', color: 'green', icon: 'cart' })];
const handlers = (): jest.Mocked<NoteActionHandlers> => ({
  onTogglePin: jest.fn(),
  onMakeReminder: jest.fn(),
  onToggleArchive: jest.fn(),
  onDelete: jest.fn(),
  onSelect: jest.fn(),
});
const checklist = makeNote({
  id: 'n1',
  kind: 'checklist',
  title: 'Grocery list',
  categoryId: 'g',
  items: [
    { id: 'i1', text: 'Milk', done: true },
    { id: 'i2', text: 'Eggs', done: false },
  ],
});

const setup = async (h = handlers()) => {
  const view = await renderHook(() => useNoteActionsSheet(categories, h), { wrapper });
  return { ...view, h };
};

describe('useNoteActionsSheet', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => jest.spyOn(haptics, 'light').mockImplementation(() => undefined));
  afterEach(() => jest.restoreAllMocks());

  it('starts closed', async () => {
    const { result } = await setup();
    expect(result.current.sheet.visible).toBe(false);
    expect(result.current.sheet.actions).toEqual([]);
  });

  it("opens with a light tap for a note: its title, category look, progress and actions", async () => {
    const { result } = await setup();
    await act(async () => result.current.open(checklist));
    expect(haptics.light).toHaveBeenCalledTimes(1);
    expect(result.current.sheet).toMatchObject({
      visible: true,
      title: 'Grocery list',
      categoryName: 'Groceries',
      categoryIcon: { ios: 'cart.fill', android: 'shopping_cart' },
      categoryColor: 'green',
      progress: { done: 1, total: 2 },
    });
    expect(result.current.sheet.actions).toEqual([
      { key: 'select', label: en.selection.select, icon: 'select', destructive: false },
      { key: 'pin', label: en.notes.pin, icon: 'pin', destructive: false },
      { key: 'makeReminder', label: en.notes.makeReminder, icon: 'alarm', destructive: false },
      { key: 'archive', label: en.notes.archive, icon: 'archive', destructive: false },
      { key: 'delete', label: en.actions.delete, icon: 'trash', destructive: true },
    ]);
  });

  it('a pinned, untitled text note without a category: Unpin, Untitled, No category, no progress', async () => {
    const { result } = await setup();
    await act(async () => result.current.open(makeNote({ id: 'p', title: '', pinned: true, pinnedPosition: 1 })));
    expect(result.current.sheet).toMatchObject({
      title: en.notes.untitled,
      categoryName: en.notes.noCategory,
      categoryIcon: null,
      categoryColor: null,
      progress: null,
    });
    expect(result.current.sheet.actions[1]).toMatchObject({ key: 'unpin', label: en.notes.unpin, icon: 'pin-slash' });
  });

  it('a pick closes the sheet, and the action runs once it has gone', async () => {
    const { result, h } = await setup();
    await act(async () => result.current.open(checklist));
    await act(async () => result.current.sheet.onSelect('delete'));
    expect(result.current.sheet.visible).toBe(false);
    expect(h.onDelete).not.toHaveBeenCalled();
    await act(async () => result.current.sheet.onDismiss());
    expect(h.onDelete).toHaveBeenCalledWith(checklist);
  });

  it('Cancel closes without doing anything', async () => {
    const { result, h } = await setup();
    await act(async () => result.current.open(checklist));
    await act(async () => result.current.sheet.onClose());
    await act(async () => result.current.sheet.onDismiss());
    expect(result.current.sheet.visible).toBe(false);
    for (const fn of Object.values(h)) expect(fn).not.toHaveBeenCalled();
  });
});
