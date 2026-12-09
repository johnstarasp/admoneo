import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { Note } from '@/domain/notes';
import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';
import { makeNote } from '@test/support/fixtures';

import { NoteScreenContainer } from '../NoteScreenContainer';

const mockNotes = {
  listNotes: jest.fn<Promise<Note[]>, []>(),
  listCategories: jest.fn(() => Promise.resolve([])),
  save: jest.fn(() => Promise.resolve()),
  deleteIfEmpty: jest.fn(() => Promise.resolve(true)),
};
jest.mock('@/services/app-services', () => ({ useServices: () => ({ notes: mockNotes }) }));

const mockListeners = new Map<string, () => void>();
const mockNavigation = {
  addListener: (type: string, cb: () => void) => {
    mockListeners.set(type, cb);
    return () => mockListeners.delete(type);
  },
};
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  Stack: { Screen: () => null },
  useNavigation: () => mockNavigation,
}));

const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

const renderContainer = (noteId: string) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference="light">
        <NoteScreenContainer noteId={noteId} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );

const fire = async (type: string) => act(async () => mockListeners.get(type)?.());

describe('NoteScreenContainer', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => {
    jest.clearAllMocks();
    mockListeners.clear();
    mockNotes.listNotes.mockResolvedValue([makeNote({ id: 'n1', title: '', body: '' })]);
  });

  it('saves typed text on blur', async () => {
    await renderContainer('n1');
    await fireEvent.changeText(await screen.findByLabelText(en.notes.titlePlaceholder), 'Milk');
    await fire('blur');
    expect(mockNotes.save).toHaveBeenCalledWith('n1', { title: 'Milk', body: '' });
  });

  it('on leaving, saves what was typed and then drops the note if empty', async () => {
    const view = await renderContainer('n1');
    await fireEvent.changeText(await screen.findByLabelText(en.notes.bodyPlaceholder), 'Eggs');
    // The navigator sends `removed` after the screen has unmounted.
    const onRemoved = mockListeners.get('removed');
    await view.unmount();
    await act(async () => onRemoved?.());
    expect(mockNotes.save).toHaveBeenCalledWith('n1', { title: '', body: 'Eggs' });
    expect(mockNotes.deleteIfEmpty).toHaveBeenCalledWith('n1');
  });

  it('drops a note left empty when the route is removed', async () => {
    const view = await renderContainer('n1');
    await screen.findByLabelText(en.notes.titlePlaceholder);
    const onRemoved = mockListeners.get('removed');
    expect(onRemoved).toBeDefined();
    await view.unmount();
    await act(async () => onRemoved?.());
    expect(mockNotes.save).not.toHaveBeenCalled();
    expect(mockNotes.deleteIfEmpty).toHaveBeenCalledWith('n1');
  });

  it('shows a not-found state with a way back for a note that is gone', async () => {
    await renderContainer('missing');
    expect(await screen.findByText(en.notes.notFoundTitle)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: en.a11y.back }));
    expect(router.back).toHaveBeenCalled();
  });
});
