import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Alert, Keyboard, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { Note, NoteCategory } from '@/domain/notes';
import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import type { NoteReminder } from '@/services/reminder-service';
import { ThemeProvider } from '@/theme';
import { makeCategory, makeNote, makeReminder } from '@test/support/fixtures';

import { NoteScreenContainer } from '../NoteScreenContainer';
import type { NoteSource } from '../use-note-view-model';

let mockStored: Note[] = [];
let mockCategories: NoteCategory[] = [];
const mockNotes = {
  getNote: jest.fn((id: string) => Promise.resolve(mockStored.find((n) => n.id === id) ?? null)),
  setKind: jest.fn(() => Promise.resolve()),
  listCategories: jest.fn(() => Promise.resolve(mockCategories)),
  save: jest.fn(() => Promise.resolve()),
  deleteIfEmpty: jest.fn(() => Promise.resolve(true)),
  createWith: jest.fn(() => Promise.resolve(makeNote({ id: 'created' }))),
};
jest.mock('react-native-reorderable-list', () => jest.requireActual('@test/support/reorderable-list-mock'));
const mockService = { loadNoteReminders: jest.fn<Promise<NoteReminder[]>, [string]>(() => Promise.resolve([])) };
jest.mock('@/services/app-services', () => ({ useServices: () => ({ notes: mockNotes, service: mockService }) }));

const mockListeners = new Map<string, () => void>();
const mockNavigation = {
  addListener: (type: string, cb: () => void) => {
    mockListeners.set(type, cb);
    return () => mockListeners.delete(type);
  },
};
type HeaderOptions = { headerLeft?: () => ReactNode; headerRight?: () => ReactNode };
const mockDisablePrevention = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  // Renders the header's sides in place, so the test can press More, Cancel and Save.
  Stack: {
    Screen: ({ options }: { options?: HeaderOptions }) => (
      <>
        {options?.headerLeft?.() ?? null}
        {options?.headerRight?.() ?? null}
      </>
    ),
  },
  useNavigation: () => mockNavigation,
  usePreventRemove: jest.fn(() => mockDisablePrevention),
}));
const routerMock = jest.requireMock<{ usePreventRemove: jest.Mock }>('expo-router');
/** The latest `usePreventRemove(prevent, callback)` the screen rendered with. */
const latestPrevention = () => {
  const call = routerMock.usePreventRemove.mock.calls.at(-1) as [boolean, (e: { repeat: () => void }) => void];
  return { prevent: call[0], onPrevented: call[1] };
};

const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

const renderContainer = (noteId: string) => renderSource({ mode: 'existing', id: noteId });
const renderSource = (source: NoteSource) =>
  render(
    <GestureHandlerRootView>
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference="light">
        <NoteScreenContainer source={source} />
      </ThemeProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>,
  );

const fire = async (type: string) => act(async () => mockListeners.get(type)?.());

describe('NoteScreenContainer', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => {
    jest.clearAllMocks();
    mockListeners.clear();
    mockStored = [makeNote({ id: 'n1', title: '', body: '' })];
    mockCategories = [];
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
  it('shows a checklist note as its items, and Return on the title adds the first item to an empty list', async () => {
    mockStored = [makeNote({ id: 'c1', kind: 'checklist', title: 'Shop', items: [] })];
    await renderContainer('c1');
    const title = await screen.findByDisplayValue('Shop');
    expect(screen.queryByLabelText(en.notes.bodyPlaceholder)).toBeNull();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    await fireEvent(title, 'submitEditing');
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    await fireEvent.changeText(screen.getByDisplayValue(''), 'Milk');
    await fire('blur');
    expect(mockNotes.save).toHaveBeenCalledWith('c1', { title: 'Shop', items: [expect.objectContaining({ text: 'Milk', done: false })] });
  });

  it('More opens the sheet with Convert to checklist; a pick closes it and converts once it has gone', async () => {
    mockStored = [makeNote({ id: 'n2', title: 'Shop', body: 'Milk' })];
    await renderContainer('n2');
    await screen.findByDisplayValue('Shop');
    await fireEvent.press(screen.getByRole('button', { name: en.notes.moreActions }));
    expect(screen.getByTestId('note-more-sheet')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: en.notes.convertToChecklist }));
    // iOS: the convert waits for the modal to report it has gone (use-sheet-choice).
    expect(screen.queryByTestId('note-more-sheet')).toBeNull();
    expect(mockNotes.setKind).not.toHaveBeenCalled();
  });

  it('Android: a pick in the More sheet converts right after it closes', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    try {
      mockStored = [makeNote({ id: 'n2', title: 'Shop', body: 'Milk' })];
      await renderContainer('n2');
      await screen.findByDisplayValue('Shop');
      await fireEvent.press(screen.getByRole('button', { name: en.notes.moreActions }));
      await fireEvent.press(screen.getByTestId('note-more-sheet-convert'));
      expect(mockNotes.setKind).toHaveBeenCalledWith('n2', 'checklist');
    } finally {
      jest.restoreAllMocks();
    }
  });

  it("lists the note's reminders and Make reminder opens the Add sheet for this note", async () => {
    mockStored = [makeNote({ id: 'n1', title: 'Groceries' })];
    mockService.loadNoteReminders.mockResolvedValueOnce([
      { reminder: makeReminder({ id: 'r1', title: 'Buy milk' }), state: { kind: 'stopped', at: null } },
    ]);
    await renderContainer('n1');
    expect(await screen.findByText('Buy milk')).toBeTruthy();
    expect(mockService.loadNoteReminders).toHaveBeenCalledWith('n1');
    await fireEvent.press(screen.getByRole('button', { name: en.notes.makeReminder }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/reminder/new', params: { noteId: 'n1' } });
  });

  it('an existing note keeps Done / More and is never guarded against leaving', async () => {
    mockStored = [makeNote({ id: 'n2', title: 'Shop', body: 'Milk' })];
    await renderContainer('n2');
    await screen.findByDisplayValue('Shop');
    expect(screen.queryByRole('button', { name: en.actions.save })).toBeNull();
    expect(screen.queryByRole('button', { name: en.actions.cancel })).toBeNull();
    expect(latestPrevention().prevent).toBe(false);
  });

  describe('a new note', () => {
    const renderNew = async (categoryId: string | null = null) => {
      const view = await renderSource({ mode: 'new', categoryId });
      await screen.findByLabelText(en.notes.titlePlaceholder);
      return view;
    };
    const saveButton = () => screen.getByRole('button', { name: en.actions.save });

    beforeEach(() => {
      jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    });

    it('shows Cancel and Save, with Save disabled until something is typed', async () => {
      await renderNew();
      expect(screen.getByRole('button', { name: en.actions.cancel })).toBeTruthy();
      expect(saveButton()).toBeDisabled();
      await fireEvent.changeText(screen.getByLabelText(en.notes.titlePlaceholder), 'Shop');
      expect(saveButton()).toBeEnabled();
    });

    it('offers no Pin, Make reminder, Archive or Delete, and no reminders section, until saved', async () => {
      await renderNew();
      for (const name of [en.notes.pin, en.notes.makeReminder, en.notes.archive, en.actions.delete]) {
        expect(screen.queryByRole('button', { name })).toBeNull();
      }
      expect(mockService.loadNoteReminders).not.toHaveBeenCalled();
    });

    it('More offers only Convert, and converts on screen without the store', async () => {
      jest.replaceProperty(Platform, 'OS', 'android');
      try {
        await renderNew();
        await fireEvent.changeText(screen.getByLabelText(en.notes.bodyPlaceholder), 'Milk');
        await fireEvent.press(screen.getByRole('button', { name: en.notes.moreActions }));
        expect(screen.getAllByRole('button', { name: /^Convert/ }).map((e) => e.props.accessibilityLabel)).toEqual([
          en.notes.convertToChecklist,
        ]);
        await fireEvent.press(screen.getByTestId('note-more-sheet-convert'));
        expect(screen.getAllByRole('checkbox')).toHaveLength(1);
        expect(mockNotes.setKind).not.toHaveBeenCalled();
      } finally {
        jest.restoreAllMocks();
      }
    });

    it('Save turns the guard off and closes at once; the note is written once, after the screen is removed', async () => {
      mockCategories = [makeCategory({ id: 'work', name: 'Work' })];
      const view = await renderNew('work');
      await fireEvent.changeText(screen.getByLabelText(en.notes.titlePlaceholder), 'Shop');
      await fireEvent.press(saveButton());
      // The guard is off before the close, so Save's own close is never asked about.
      expect(mockDisablePrevention).toHaveBeenCalled();
      expect(mockDisablePrevention.mock.invocationCallOrder[0]).toBeLessThan(
        jest.mocked(router.back).mock.invocationCallOrder[0],
      );
      expect(router.back).toHaveBeenCalledTimes(1);
      expect(latestPrevention().prevent).toBe(false);
      // No write is in flight while the screen is up: there is nothing for a Discard to race.
      expect(mockNotes.createWith).not.toHaveBeenCalled();
      const onRemoved = mockListeners.get('removed');
      await view.unmount();
      await act(async () => onRemoved?.());
      expect(mockNotes.createWith).toHaveBeenCalledTimes(1);
      expect(mockNotes.createWith).toHaveBeenCalledWith({ kind: 'text', title: 'Shop', body: '', items: [], categoryId: 'work' });
      expect(mockNotes.save).not.toHaveBeenCalled();
      expect(mockNotes.deleteIfEmpty).not.toHaveBeenCalled();
    });

    it('puts the keyboard down before Save closes the note (closing with it up crashed Android)', async () => {
      const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
      await renderNew();
      await fireEvent.changeText(screen.getByLabelText(en.notes.titlePlaceholder), 'Shop');
      await fireEvent.press(saveButton());
      expect(dismiss).toHaveBeenCalled();
      expect(dismiss.mock.invocationCallOrder[0]).toBeLessThan(jest.mocked(router.back).mock.invocationCallOrder[0]);
      dismiss.mockRestore();
    });

    it('Cancel after Save does not go back a second time', async () => {
      await renderNew();
      await fireEvent.changeText(screen.getByLabelText(en.notes.titlePlaceholder), 'Shop');
      await fireEvent.press(saveButton());
      await fireEvent.press(screen.getByRole('button', { name: en.actions.cancel }));
      expect(router.back).toHaveBeenCalledTimes(1);
    });

    it('Cancel on an empty draft just closes: no guard, nothing written', async () => {
      const view = await renderNew();
      expect(latestPrevention().prevent).toBe(false);
      await fireEvent.press(screen.getByRole('button', { name: en.actions.cancel }));
      expect(router.back).toHaveBeenCalled();
      const onRemoved = mockListeners.get('removed');
      await view.unmount();
      await act(async () => onRemoved?.());
      expect(Alert.alert).not.toHaveBeenCalled();
      expect(mockNotes.save).not.toHaveBeenCalled();
      expect(mockNotes.createWith).not.toHaveBeenCalled();
      expect(mockNotes.deleteIfEmpty).not.toHaveBeenCalled();
    });

    it('leaving with text asks "Discard this note?"; Keep editing stays, Discard leaves and writes nothing', async () => {
      const view = await renderNew();
      await fireEvent.changeText(screen.getByLabelText(en.notes.bodyPlaceholder), 'Eggs');
      expect(latestPrevention().prevent).toBe(true);
      const repeat = jest.fn();
      await act(async () => latestPrevention().onPrevented({ repeat }));
      const [title, message, buttons] = jest.mocked(Alert.alert).mock.calls.at(-1)!;
      expect(title).toBe(en.notes.discardNewTitle);
      expect(message).toBeUndefined();
      expect(buttons?.map((b) => [b.text, b.style])).toEqual([
        [en.notes.keepEditing, 'cancel'],
        [en.notes.discard, 'destructive'],
      ]);
      expect(repeat).not.toHaveBeenCalled();
      await act(async () => buttons?.[1].onPress?.());
      expect(repeat).toHaveBeenCalled();
      expect(latestPrevention().prevent).toBe(false);
      const onRemoved = mockListeners.get('removed');
      await view.unmount();
      await act(async () => onRemoved?.());
      expect(mockNotes.save).not.toHaveBeenCalled();
      expect(mockNotes.createWith).not.toHaveBeenCalled();
      expect(mockNotes.deleteIfEmpty).not.toHaveBeenCalled();
    });
  });
});
