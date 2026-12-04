import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Keyboard, Linking, Platform, StyleSheet, TextInput } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Storage from 'expo-sqlite/kv-store';

import { updateSettings } from '@/data/settings';
import type { Reminder, Result } from '@/domain/types';
import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import type { ReminderDraft } from '@/services/reminder-service';
import { ThemeProvider } from '@/theme';
import { makeReminder } from '@test/support/fixtures';

import { EditReminderScreen } from '../EditReminderScreen';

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
const mockServices = { service: mockService, scheduler: { isAlarmSupported: () => true, apply: jest.fn() } };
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
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn() },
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
const router = jest.requireMock<{ router: { back: jest.Mock } }>('expo-router').router;

async function renderSheet(reminderId?: string) {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference="light">
        <EditReminderScreen reminderId={reminderId} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('EditReminderScreen', () => {
  beforeAll(() => initI18n('en'));

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
    jest.clearAllMocks();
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
});
