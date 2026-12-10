import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Alert, Platform, type AlertButton } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { updateSettings } from '@/data/settings';
import { haptics } from '@/features/shared/haptics';
import type { Note } from '@/domain/notes';
import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';
import { makeNote } from '@test/support/fixtures';
import { listHolding } from '@test/support/reorderable-list-mock';

import { DRAG_HANDLE_STRIP_WIDTH } from '../constants';
import { NotesScreenContainer } from '../NotesScreenContainer';

const mockNotes = {
  listNotes: jest.fn<Promise<Note[]>, []>(),
  listCategories: jest.fn(() => Promise.resolve([])),
  // Never settles: whatever the screen shows after a drop comes from the optimistic order.
  move: jest.fn(() => new Promise<void>(() => undefined)),
  remove: jest.fn(() => Promise.resolve()),
};
jest.mock('@/services/app-services', () => ({ useServices: () => ({ notes: mockNotes }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, Stack: { Screen: () => null } }));
jest.mock('react-native-reorderable-list', () => jest.requireActual('@test/support/reorderable-list-mock'));
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => jest.requireActual('@test/support/swipeable-mock'));

const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

const renderNotes = () =>
  render(
    <GestureHandlerRootView>
      <SafeAreaProvider initialMetrics={metrics}>
        <ThemeProvider preference="light">
          <NotesScreenContainer />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>,
  );

const rowOrder = () => screen.getAllByTestId(/^note-row-/).map((r) => r.props.testID);

describe('NotesScreenContainer', () => {
  beforeAll(() => initI18n('en'));
  afterEach(() => jest.restoreAllMocks());
  beforeEach(() => {
    updateSettings({ notesSort: 'manual', notesTipDismissed: true });
    mockNotes.listNotes.mockResolvedValue([
      makeNote({ id: 'a', title: 'Alpha', position: 1 }),
      makeNote({ id: 'b', title: 'Bravo', position: 2 }),
      makeNote({ id: 'c', title: 'Charlie', position: 3 }),
    ]);
  });

  it('shows a drop in its new order at once, before the move is stored', async () => {
    await renderNotes();
    await waitFor(() => expect(rowOrder()).toEqual(['note-row-a', 'note-row-b', 'note-row-c']));
    // The list drags only from the handles' strip, so a swipe on a row scrolls the page.
    expect((listHolding('c').panGesture as { config: { hitSlop: unknown } }).config.hitSlop).toEqual({
      right: 0,
      width: DRAG_HANDLE_STRIP_WIDTH,
    });

    await act(async () => listHolding('c').onReorder({ from: 2, to: 0 }));

    expect(mockNotes.move).toHaveBeenCalledWith('c', 'rest', null, 'a');
    expect(rowOrder()).toEqual(['note-row-c', 'note-row-a', 'note-row-b']);
  });

  it('confirms a delete, with the tap of feedback only once it is confirmed', async () => {
    const light = jest.spyOn(haptics, 'light').mockImplementation(() => undefined);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderNotes();
    await waitFor(() => expect(rowOrder()).toHaveLength(3));
    const deleteB = () => fireEvent(screen.getByTestId('note-row-b'), 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });
    const button = (style: AlertButton['style']) => (alert.mock.lastCall?.[2] ?? []).find((b) => b.style === style);

    await deleteB();
    await act(async () => button('cancel')?.onPress?.());
    expect(light).not.toHaveBeenCalled();
    expect(mockNotes.remove).not.toHaveBeenCalled();

    await deleteB();
    await act(async () => button('destructive')?.onPress?.());
    expect(light).toHaveBeenCalledTimes(1);
    expect(mockNotes.remove).toHaveBeenCalledWith('b');
  });

  it("a long press opens the one actions sheet with a light tap; Delete closes it, then asks first", async () => {
    const light = jest.spyOn(haptics, 'light').mockImplementation(() => undefined);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderNotes();
    await waitFor(() => expect(rowOrder()).toHaveLength(3));
    await fireEvent(screen.getByLabelText(/^Bravo/), 'longPress');
    expect(light).toHaveBeenCalledTimes(1);
    expect(within(screen.getByTestId('note-actions-sheet')).getByText('Bravo')).toBeTruthy();
    expect(screen.getAllByTestId('note-actions-sheet')).toHaveLength(1);

    await fireEvent.press(screen.getByTestId('note-actions-sheet-delete'));
    // The sheet closes; the confirm waits for it to be gone (on iOS, until the modal reports it: use-sheet-choice).
    expect(screen.queryByTestId('note-actions-sheet')).toBeNull();
    expect(alert).not.toHaveBeenCalled();
  });

  it('Android: a pick in the actions sheet runs right after it closes', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderNotes();
    await waitFor(() => expect(rowOrder()).toHaveLength(3));
    await fireEvent(screen.getByLabelText(/^Bravo/), 'longPress');
    await fireEvent.press(screen.getByTestId('note-actions-sheet-delete'));
    expect(screen.queryByTestId('note-actions-sheet')).toBeNull();
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.lastCall?.[1]).toContain('Bravo');
  });
});
