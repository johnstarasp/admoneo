import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { NoteCategory } from '@/domain/notes';
import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';
import { makeCategory } from '@test/support/fixtures';
import { listHolding } from '@test/support/reorderable-list-mock';

import { DRAG_HANDLE_STRIP_WIDTH } from '../../constants';
import { CategoriesScreenContainer } from '../CategoriesScreenContainer';

jest.mock('react-native-reorderable-list', () => jest.requireActual('@test/support/reorderable-list-mock'));
jest.mock('expo-router', () => ({ ...jest.requireActual('expo-router'), useIsFocused: () => true }));

const mockNotes = {
  listCategories: jest.fn<Promise<NoteCategory[]>, []>(),
  moveCategory: jest.fn((..._args: unknown[]) => Promise.resolve()),
  categoryNameTaken: jest.fn(() => Promise.resolve(false)),
};
jest.mock('@/services/app-services', () => ({ useServices: () => ({ notes: mockNotes }) }));

const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const renderScreen = async () => {
  const r = await render(
    <GestureHandlerRootView>
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference="light">
        <CategoriesScreenContainer />
      </ThemeProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>,
  );
  await screen.findByText(en.categories.newCategory);
  return r;
};

describe('CategoriesScreenContainer', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => jest.clearAllMocks());

  it('lists the categories (a default by its translated name) and the new button', async () => {
    mockNotes.listCategories.mockResolvedValue([
      makeCategory({ id: 'g', name: null, defaultKey: 'general', position: 1 }),
      makeCategory({ id: 'p', name: 'Pets', position: 2 }),
    ]);
    await renderScreen();
    expect(await screen.findByText('General')).toBeTruthy();
    expect(screen.getByText('Pets')).toBeTruthy();
    expect(screen.queryByText(en.categories.emptyTitle)).toBeNull();
    expect(screen.queryByTestId('empty-illustration', { includeHiddenElements: true })).toBeNull();
  });

  it('shows the empty state when every category was deleted', async () => {
    mockNotes.listCategories.mockResolvedValue([]);
    await renderScreen();
    expect(await screen.findByText(en.categories.emptyTitle)).toBeTruthy();
    expect(screen.getByTestId('empty-illustration', { includeHiddenElements: true })).toBeTruthy();
  });

  it('drags only from the handles: the list pan starts in the handle strip, so swipes on a row scroll', async () => {
    mockNotes.listCategories.mockResolvedValue([makeCategory({ id: 'a', name: 'A', position: 1 })]);
    await renderScreen();
    await screen.findByText('A');
    expect((listHolding('a').panGesture as { config: { hitSlop: unknown } }).config.hitSlop).toEqual({
      right: 0,
      width: DRAG_HANDLE_STRIP_WIDTH,
    });
  });

  it('a drop on the list calls moveCategory', async () => {
    mockNotes.listCategories.mockResolvedValue([
      makeCategory({ id: 'a', name: 'A', position: 1 }),
      makeCategory({ id: 'b', name: 'B', position: 2 }),
    ]);
    await renderScreen();
    await screen.findByText('A');
    await act(async () => listHolding('a').onReorder({ from: 0, to: 1 }));
    expect(mockNotes.moveCategory).toHaveBeenCalledWith('a', 'b', null);
  });

  it('tapping a row opens the editor for it; New opens a blank one', async () => {
    mockNotes.listCategories.mockResolvedValue([makeCategory({ id: 'a', name: 'Alpha', position: 1 })]);
    await renderScreen();
    await fireEvent.press(await screen.findByText('Alpha'));
    expect(screen.getByLabelText(en.categories.name).props.value).toBe('Alpha');
    await fireEvent.press(screen.getByRole('button', { name: en.actions.cancel }));
    expect(screen.queryByTestId('category-editor')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: en.categories.newCategory }));
    expect(screen.getByLabelText(en.categories.name).props.value).toBe('');
  });
});
