import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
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

  it('shows a not-found state with a close button in edit mode', async () => {
    mockService.get.mockResolvedValue(null);
    await renderSheet('missing');
    expect(await screen.findByText(en.edit.notFoundTitle)).toBeTruthy();
    await fireEvent.press(screen.getByText(en.a11y.close));
    expect(router.back).toHaveBeenCalled();
  });
});
