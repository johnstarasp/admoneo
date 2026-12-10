import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Keyboard, Linking, Platform, StyleSheet, TextInput } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Storage from 'expo-sqlite/kv-store';

import { updateSettings } from '@/data/settings';
import type { Note } from '@/domain/notes';
import type { Reminder, Result } from '@/domain/types';
import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import type { ReminderDraft } from '@/services/reminder-service';
import { ThemeProvider } from '@/theme';
import { makeNote, makeReminder } from '@test/support/fixtures';
import { shownPrompt } from '@test/support/prompts';

import { EditReminderScreenContainer as EditReminderScreen } from '../EditReminderScreenContainer';
import { aboveKeyboardOffset, keyboardBottomOffset, revealOffset } from '../scroll-offsets';

const NOW = new Date(2026, 11, 3, 12, 0).getTime();

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));

const mockService = {
  create: jest.fn<Promise<Result<Reminder, 'emptyTitle'>>, [ReminderDraft]>(),
  update: jest.fn(),
  get: jest.fn<Promise<Reminder | null>, [string]>(),
};
const mockNotes = { getNote: jest.fn<Promise<Note | null>, [string]>(() => Promise.resolve(null)) };
const mockServices = { service: mockService, notes: mockNotes, scheduler: { isAlarmSupported: () => true, apply: jest.fn() } };
jest.mock('@/services/app-services', () => ({ useServices: () => mockServices }));
jest.mock('@/services/notification-permissions', () => ({
  getNotificationPermission: jest.fn(() => Promise.resolve('granted')),
  ensureNotificationPermission: jest.fn(() => Promise.resolve('granted')),
}));
jest.mock('@/services/alarm-permissions', () => ({
  isAlarmKitSupported: jest.fn(() => true),
  getAlarmAvailability: jest.fn(() => 'notDetermined'),
  ensureAlarmPermission: jest.fn(() => Promise.resolve('authorized')),
  openAlarmSettings: jest.fn(),
}));
jest.mock('@/i18n/use-locale', () => ({ useLocale: () => ({ lang: 'en', uses24h: true }) }));
type TransitionEnd = (e: { data: { closing: boolean } }) => void;
const mockNavigation = {
  listeners: [] as TransitionEnd[],
  addListener: jest.fn((type: string, cb: TransitionEnd) => {
    if (type === 'transitionEnd') mockNavigation.listeners.push(cb);
    return () => undefined;
  }),
};
const mockDisablePrevention = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn() },
  useNavigation: () => mockNavigation,
  usePreventRemove: jest.fn(() => mockDisablePrevention),
}));
jest.mock('@/features/shared/haptics', () => ({ haptics: { success: jest.fn(), light: jest.fn() } }));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));

const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
/** RN's Jest TextInput mock shares one prototype; record which input (by a11y label) each call targets. */
type MockTextInput = { props: { accessibilityLabel?: string } };
function spyOnFocus(): string[] {
  const focused: string[] = [];
  const proto = (TextInput as unknown as { prototype: { focus: () => void } }).prototype;
  jest.spyOn(proto, 'focus').mockImplementation(function (this: MockTextInput) {
    focused.push(this.props.accessibilityLabel ?? '');
  });
  return focused;
}
const alarms = jest.requireMock<{
  ensureAlarmPermission: jest.Mock;
  getAlarmAvailability: jest.Mock;
  openAlarmSettings: jest.Mock;
}>('@/services/alarm-permissions');
const routerMock = jest.requireMock<{ router: { back: jest.Mock }; usePreventRemove: jest.Mock }>('expo-router');
const router = routerMock.router;
type PreventCallback = (e: { data: { action: unknown }; repeat: () => void }) => void;
/** The latest `usePreventRemove(prevent, callback)` the sheet rendered with. */
function preventRemove(): { prevent: boolean; callback: PreventCallback } {
  const calls = routerMock.usePreventRemove.mock.calls;
  const [prevent, callback] = calls[calls.length - 1] as [boolean, PreventCallback];
  return { prevent, callback };
}

async function renderSheet(reminderId?: string, noteId?: string) {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference="light">
        <EditReminderScreen reminderId={reminderId} noteId={noteId} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('EditReminderScreen', () => {
  beforeAll(() => initI18n('en'));

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
    jest.clearAllMocks();
    mockNavigation.listeners = [];
    Storage.clear();
    updateSettings({});
    mockService.create.mockImplementation(async (d) => ({ ok: true, value: makeReminder({ title: d.title }) }));
  });

  afterEach(() => jest.useRealTimers());

  it('adds a reminder in three taps: type, pick a time, Add', async () => {
    await renderSheet();
    await fireEvent.changeText(screen.getByLabelText(en.edit.what), 'Pick up package');
    await fireEvent.press(screen.getByText('In 1 h'));
    await fireEvent.press(await screen.findByText('Add · 13:00 today'));

    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(mockService.create).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Pick up package', schedule: { type: 'once', dueAt: NOW + 3_600_000 } }),
    );
  });

  it('shows Alarm / Notification / Both, Repeat and Snooze', async () => {
    await renderSheet();
    expect(screen.getByLabelText(en.home.alertKind.alarm)).toBeTruthy();
    expect(screen.getByText(en.edit.alertBoth)).toBeTruthy();
    expect(screen.getByText(en.edit.repeatValue.never)).toBeTruthy();
    expect(screen.getByText('10 min')).toBeTruthy();
  });

  it('alarm permission denied on save: keeps the sheet open with the alarms-off hint, Settings and Done', async () => {
    alarms.ensureAlarmPermission.mockResolvedValueOnce('denied');
    await renderSheet();
    await fireEvent.changeText(screen.getByLabelText(en.edit.what), 'Wake up');
    await fireEvent.press(screen.getByText('In 1 h'));
    await fireEvent.press(screen.getByLabelText(en.home.alertKind.alarm));
    await fireEvent.press(await screen.findByText('Add · 13:00 today'));

    expect(await screen.findByText(en.edit.hint.savedAlarmsOff)).toBeTruthy();
    expect(mockService.create).toHaveBeenCalledWith(expect.objectContaining({ alertMode: 'alarm' }));
    expect(router.back).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: `${en.edit.openSettings} ›` })).toBeTruthy();
    await fireEvent.press(screen.getByText(en.actions.done));
    expect(router.back).toHaveBeenCalled();
  });

  it.each(['android', 'ios'] as const)(
    '%s: Open Settings on the alarms-off hints goes to the targeted alarm settings',
    async (os) => {
      jest.replaceProperty(Platform, 'OS', os);
      const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
      try {
        // Saved just now with alarms denied.
        alarms.ensureAlarmPermission.mockResolvedValueOnce('denied');
        await renderSheet();
        await fireEvent.changeText(screen.getByLabelText(en.edit.what), 'Wake up');
        await fireEvent.press(screen.getByText('In 1 h'));
        await fireEvent.press(screen.getByLabelText(en.home.alertKind.alarm));
        await fireEvent.press(await screen.findByText('Add · 13:00 today'));
        await screen.findByText(en.edit.hint.savedAlarmsOff);
        await fireEvent.press(screen.getByRole('link', { name: `${en.edit.openSettings} ›` }));
        expect(alarms.openAlarmSettings).toHaveBeenCalledTimes(1);

        // Already denied while choosing Alarm (the alarmsOff hint).
        alarms.getAlarmAvailability.mockReturnValueOnce('denied');
        await renderSheet();
        await fireEvent.press(screen.getByLabelText(en.home.alertKind.alarm));
        await screen.findByText(en.edit.hint.alarmsOff);
        await fireEvent.press(screen.getByRole('link', { name: `${en.edit.openSettings} ›` }));
        expect(alarms.openAlarmSettings).toHaveBeenCalledTimes(2);
        expect(openSettings).not.toHaveBeenCalled(); // iOS gets app settings through openAlarmSettings
      } finally {
        jest.restoreAllMocks();
      }
    },
  );

  it('shows a not-found state with a close button in edit mode', async () => {
    mockService.get.mockResolvedValue(null);
    await renderSheet('missing');
    expect(await screen.findByText(en.edit.notFoundTitle)).toBeTruthy();
    await fireEvent.press(screen.getByText(en.a11y.close));
    expect(router.back).toHaveBeenCalled();
  });

  it('keeps the primary button in a sticky footer outside the scrolling form', async () => {
    await renderSheet();
    await fireEvent.press(screen.getByText('In 1 h'));
    const button = await screen.findByLabelText('Add · 13:00 today');
    // The library mock renders KeyboardAwareScrollView as a ScrollView and KeyboardStickyView as a View:
    // the button must not live inside the scroll view, or the keyboard could cover it.
    const ancestors: string[] = [];
    for (let node = button.parent; node; node = node.parent) ancestors.push(String(node.type));
    expect(ancestors.length).toBeGreaterThan(0);
    expect(ancestors).not.toContain('RCTScrollView');
    // ...while the form fields do scroll.
    const titleAncestors: string[] = [];
    for (let node = screen.getByLabelText(en.edit.what).parent; node; node = node.parent) titleAncestors.push(String(node.type));
    expect(titleAncestors).toContain('RCTScrollView');
  });

  it('moves focus from the title to the note on return, keeping the keyboard up', async () => {
    const focused = spyOnFocus();
    await renderSheet();
    const title = screen.getByLabelText(en.edit.what);
    expect(title.props.returnKeyType).toBe('next');
    expect(title.props.submitBehavior).toBe('submit');
    await fireEvent(title, 'submitEditing');
    expect(focused).toEqual([en.edit.notePlaceholder]);
  });

  it('dismisses the keyboard on return in the note', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    await renderSheet();
    const note = screen.getByLabelText(en.edit.notePlaceholder);
    expect(note.props.returnKeyType).toBe('done');
    expect(note.props.submitBehavior).toBe('blurAndSubmit');
    await fireEvent(note, 'submitEditing');
    expect(dismiss).toHaveBeenCalled();
  });

  describe('large text', () => {
    afterEach(() => {
      mockFontScale = 1;
    });

    it('at the default size keeps Cancel · title in one row and Add in the footer', async () => {
      await renderSheet();
      const bar = screen.getByTestId('edit-top-bar');
      expect(within(bar).getByText(en.actions.cancel)).toBeTruthy();
      expect(within(bar).getByText(en.edit.titleNew)).toBeTruthy();
      expect(screen.queryByTestId('edit-top-actions')).toBeNull();
      expect(screen.queryByTestId('edit-top-save')).toBeNull();
      expect(screen.getByLabelText(en.edit.what).props.multiline).toBeFalsy();
      await fireEvent.press(screen.getByText('In 1 h'));
      expect(await screen.findByText('Add · 13:00 today')).toBeTruthy();
    });

    it('at 2× puts Cancel and Add on their own row, the title on its own line, and Add works', async () => {
      mockFontScale = 2;
      await renderSheet();
      const actions = screen.getByTestId('edit-top-actions');
      expect(within(actions).getByText(en.actions.cancel)).toBeTruthy();
      expect(within(actions).queryByText(en.edit.titleNew)).toBeNull();
      // Capped like a title so Cancel and Add / Save share one row in Greek too.
      expect(within(actions).getByText(en.actions.cancel).props.maxFontSizeMultiplier).toBe(1.6);
      expect(within(screen.getByTestId('edit-top-bar')).getByText(en.edit.titleNew)).toBeTruthy();
      // A long title wraps instead of scrolling sideways out of sight.
      expect(screen.getByLabelText(en.edit.what).props.multiline).toBe(true);

      await fireEvent.changeText(screen.getByLabelText(en.edit.what), 'Pick up package');
      await fireEvent.press(screen.getByText('In 1 h'));
      // The short verb is shown; VoiceOver / TalkBack still hear the full label. No second Add in the footer.
      const add = within(actions).getByLabelText('Add · 13:00 today');
      expect(within(add).getByText(en.actions.add)).toBeTruthy();
      expect(screen.getAllByLabelText('Add · 13:00 today')).toHaveLength(1);
      await fireEvent.press(add);
      await waitFor(() => expect(router.back).toHaveBeenCalled());
      expect(mockService.create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Pick up package' }));
    });

    it('on Android at 2× keeps two lines of room for a wrapped placeholder while a field is empty', async () => {
      jest.replaceProperty(Platform, 'OS', 'android');
      try {
        mockFontScale = 2;
        await renderSheet();
        const minHeight = () => StyleSheet.flatten(screen.getByLabelText(en.edit.what).props.style).minHeight;
        expect(minHeight()).toBe(2 * 22 * 2 + 8);
        await fireEvent.changeText(screen.getByLabelText(en.edit.what), 'Pick up package');
        expect(minHeight()).toBeUndefined();
      } finally {
        jest.restoreAllMocks();
      }
    });

    it('at 2× disables the header Add until it can save', async () => {
      mockFontScale = 2;
      await renderSheet();
      const add = screen.getByTestId('edit-top-save');
      expect(add.props.accessibilityState).toMatchObject({ disabled: true });
    });
  });

  describe('opening the Add sheet', () => {
    it('focuses the title only after the sheet has finished sliding in', async () => {
      const focused = spyOnFocus();
      await renderSheet();
      const title = screen.getByLabelText(en.edit.what);
      // No autoFocus: focusing mid-animation scrolled the form past the title and dropped the first key.
      expect(title.props.autoFocus).toBeFalsy();
      expect(focused).toEqual([]);
      mockNavigation.listeners.forEach((l) => l({ data: { closing: true } }));
      expect(focused).toEqual([]);
      mockNavigation.listeners.forEach((l) => l({ data: { closing: false } }));
      expect(focused).toEqual([en.edit.what]);
      jest.restoreAllMocks();
    });

    it('still focuses the title if no transition event arrives', async () => {
      const focused = spyOnFocus();
      await renderSheet();
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      expect(focused).toEqual([en.edit.what]);
      jest.restoreAllMocks();
    });

    it('does not take focus back when the user already tapped another field', async () => {
      const focused = spyOnFocus();
      await renderSheet();
      const note = screen.getByLabelText(en.edit.notePlaceholder);
      const current = jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue(note as never);
      mockNavigation.listeners.forEach((l) => l({ data: { closing: false } }));
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      expect(focused).toEqual([]);
      current.mockRestore();
      jest.restoreAllMocks();
    });

    it('does not focus the title of a sheet prefilled from a note, even after the fallback (T5a)', async () => {
      const focused = spyOnFocus();
      mockNotes.getNote.mockResolvedValue(makeNote({ id: 'n1', title: 'Groceries', body: 'Milk' }));
      await renderSheet(undefined, 'n1');
      expect(await screen.findByDisplayValue('Groceries')).toBeTruthy();
      mockNavigation.listeners.forEach((l) => l({ data: { closing: false } }));
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      expect(focused).toEqual([]);
      jest.restoreAllMocks();
    });

    it('a slow note read never focuses the title, before or after it arrives', async () => {
      const focused = spyOnFocus();
      let resolve: (n: Note) => void = () => undefined;
      mockNotes.getNote.mockReturnValue(new Promise<Note>((r) => (resolve = r)));
      await renderSheet(undefined, 'n1');
      mockNavigation.listeners.forEach((l) => l({ data: { closing: false } }));
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      expect(focused).toEqual([]);
      await act(async () => resolve(makeNote({ id: 'n1', title: 'Groceries' })));
      expect(await screen.findByDisplayValue('Groceries')).toBeTruthy();
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      expect(focused).toEqual([]);
      jest.restoreAllMocks();
    });

    it('focuses the title when the note is missing (a plain Add sheet)', async () => {
      const focused = spyOnFocus();
      mockNotes.getNote.mockResolvedValue(null);
      await renderSheet(undefined, 'gone');
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      expect(focused).toEqual([en.edit.what]);
      jest.restoreAllMocks();
    });

    it('focuses the title only once when both the transition event and the fallback fire', async () => {
      const focused = spyOnFocus();
      await renderSheet();
      mockNavigation.listeners.forEach((l) => l({ data: { closing: false } }));
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      expect(focused).toEqual([en.edit.what]);
      jest.restoreAllMocks();
    });

    it('does not focus anything when editing', async () => {
      const focused = spyOnFocus();
      mockService.get.mockResolvedValue(makeReminder({ id: 'r1', schedule: { type: 'once', dueAt: NOW + 3_600_000 } }));
      await renderSheet('r1');
      await screen.findByText(en.edit.titleEdit);
      mockNavigation.listeners.forEach((l) => l({ data: { closing: false } }));
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      expect(focused).toEqual([]);
      jest.restoreAllMocks();
    });
  });

  it('closes the keyboard when an alert mode is tapped', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    await renderSheet();
    await fireEvent.press(screen.getByLabelText(en.home.alertKind.alarm));
    expect(dismiss).toHaveBeenCalled();
    jest.restoreAllMocks();
  });

  describe('discarding a draft', () => {
    it('closes at once while nothing was changed', async () => {
      await renderSheet();
      expect(preventRemove().prevent).toBe(false);
    });

    it('asks "Discard changes?" once something was typed; Keep editing stays, Discard closes', async () => {
      await renderSheet();
      await fireEvent.changeText(screen.getByLabelText(en.edit.what), 'Pick up package');
      expect(preventRemove().prevent).toBe(true);

      const repeat = jest.fn();
      await act(async () => preventRemove().callback({ data: { action: { type: 'GO_BACK' } }, repeat }));
      const { title, message, buttons } = shownPrompt()!;
      expect(title).toBe(en.edit.discard.title);
      expect(message).toBe("Your changes won't be saved.");
      expect(buttons.map((b) => b.text)).toEqual([en.edit.discard.keepEditing, en.edit.discard.discard]);
      expect(buttons[0].style).toBe('cancel');
      expect(buttons[1].style).toBe('destructive');

      buttons[0].onPress?.();
      expect(repeat).not.toHaveBeenCalled();
      await act(async () => buttons[1].onPress?.());
      expect(repeat).toHaveBeenCalledTimes(1);
      // Discarded: the sheet stops guarding itself, so the repeated action is not caught again.
      expect(preventRemove().prevent).toBe(false);
      jest.restoreAllMocks();
    });

    it('a successful save closes without asking', async () => {
      await renderSheet();
      await fireEvent.changeText(screen.getByLabelText(en.edit.what), 'Pick up package');
      await fireEvent.press(screen.getByText('In 1 h'));
      await fireEvent.press(await screen.findByText('Add · 13:00 today'));
      await waitFor(() => expect(router.back).toHaveBeenCalled());
      // The guard is lifted before closing (the re-render with the saved state may not have happened yet).
      expect(mockDisablePrevention.mock.invocationCallOrder[0]).toBeLessThan(router.back.mock.invocationCallOrder[0]);
      expect(shownPrompt()).toBeNull();
      jest.restoreAllMocks();
    });
  });

  describe('keyboardBottomOffset', () => {
    it('keeps a focused field just above the part of the sticky footer that rides on the keyboard', () => {
      // Footer 100 high with 34 of safe-area padding: lifted with 34 − 8 trimmed, so 74 covers the form; + 8 gap.
      expect(keyboardBottomOffset(100, 34, true)).toBe(82);
      // No home indicator: padding 16 (lg) → 92 covers; + 8.
      expect(keyboardBottomOffset(100, 16, true)).toBe(100);
    });

    it('without a sticky footer only the small gap is kept', () => {
      expect(keyboardBottomOffset(34, 34, false)).toBe(8);
    });
  });
  describe('revealOffset', () => {
    // Viewport 600 high, gap 16.
    it('scrolls just far enough that an opened card ends inside the viewport', () => {
      // Card 400..800 while scrolled to 0: its bottom (800 + 16) must reach 600 → scroll to 216.
      expect(revealOffset(400, 400, 0, 600, 16)).toBe(216);
    });

    it('leaves the form alone when the card is already fully visible', () => {
      expect(revealOffset(100, 300, 0, 600, 16)).toBeNull();
      expect(revealOffset(400, 400, 300, 600, 16)).toBeNull();
    });

    it('a card taller than the viewport is aligned by its top, never scrolled past it', () => {
      expect(revealOffset(400, 900, 0, 600, 16)).toBe(384);
    });
  });
});

describe('EditReminderScreen quick add', () => {
  beforeAll(() => initI18n('en'));

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
    jest.clearAllMocks();
    mockNavigation.listeners = [];
    Storage.clear();
    updateSettings({});
    mockService.create.mockImplementation(async (d) => ({ ok: true, value: makeReminder({ title: d.title }) }));
  });

  afterEach(() => jest.useRealTimers());

  const typeTitle = async (text: string) => {
    await fireEvent.changeText(screen.getByLabelText(en.edit.what), text);
    await act(async () => {
      jest.advanceTimersByTime(150);
    });
  };

  it('Use fills the time and strips the understood words from the title', async () => {
    await renderSheet();
    await typeTitle('Call mom tomorrow at 6');
    // Typing alone changes nothing.
    expect(screen.getByLabelText(en.edit.what).props.value).toBe('Call mom tomorrow at 6');
    await fireEvent.press(screen.getByLabelText('Understood: Tomorrow at 18:00. Double-tap to use.'));

    expect(screen.getByLabelText(en.edit.what).props.value).toBe('Call mom');
    expect(screen.getByText('Add · 18:00 tomorrow')).toBeTruthy();
    expect(screen.queryByTestId('quick-parse-chip')).toBeNull();
    await fireEvent.press(screen.getByText('Add · 18:00 tomorrow'));
    await waitFor(() =>
      expect(mockService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Call mom',
          schedule: { type: 'once', dueAt: new Date(2026, 11, 4, 18, 0).getTime() },
        }),
      ),
    );
  });

  it('Use fills a repeat', async () => {
    await renderSheet();
    await typeTitle('Vitamins every day 9am');
    await fireEvent.press(screen.getByText(en.edit.quickParse.use));
    expect(screen.getByLabelText(en.edit.what).props.value).toBe('Vitamins');
    expect(screen.getByText('Every day')).toBeTruthy();
    expect(screen.getByText('Add · 09:00, every day')).toBeTruthy();
  });

  it('× hides the suggestion and leaves the form alone', async () => {
    await renderSheet();
    await typeTitle('Call mom tomorrow at 6');
    await fireEvent.press(screen.getByLabelText(en.edit.quickParse.dismiss));
    expect(screen.queryByTestId('quick-parse-chip')).toBeNull();
    expect(screen.getByLabelText(en.edit.what).props.value).toBe('Call mom tomorrow at 6');
    expect(screen.getByText(en.actions.add)).toBeTruthy();
  });
});

describe('aboveKeyboardOffset', () => {
  it('scrolls a card under the keyboard up by its overflow', () => {
    // screen 667, keyboard 300, 8 pt kept above it: the limit is 359; a card ending at 450 overflows by 91.
    expect(aboveKeyboardOffset({ top: 300, bottom: 450 }, 100, 667, 300, 8, 20)).toBe(111);
  });

  it('aligns a card taller than the room by its top, under the top of the scroll view', () => {
    // Overflow 241, but the card's top may only rise 192 (to 8 pt under the view top at 100).
    expect(aboveKeyboardOffset({ top: 300, bottom: 600 }, 100, 667, 300, 8, 20)).toBe(212);
  });

  it('leaves a card that already clears the keyboard', () => {
    expect(aboveKeyboardOffset({ top: 250, bottom: 350 }, 100, 667, 300, 8, 20)).toBeNull();
  });

  it('does nothing while the keyboard is down', () => {
    expect(aboveKeyboardOffset({ top: 800, bottom: 900 }, 100, 667, 0, 8, 20)).toBeNull();
  });
});
