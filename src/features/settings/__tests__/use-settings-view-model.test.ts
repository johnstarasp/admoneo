import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AppState } from 'react-native';
import i18next from 'i18next';

import { DEFAULT_SETTINGS, getSettings, updateSettings } from '@/data/settings';
import { initI18n } from '@/i18n';

import { useSettingsViewModel } from '../use-settings-view-model';

const mockAlarmSupported = jest.fn(() => true);
const mockServices = { service: {}, scheduler: { isAlarmSupported: mockAlarmSupported } };
jest.mock('@/services/app-services', () => ({ useServices: () => mockServices }));

const mockGetPermission = jest.fn<Promise<string>, []>();
jest.mock('@/services/notification-permissions', () => ({
  getNotificationPermission: () => mockGetPermission(),
}));

const mockRegister = jest.fn(() => Promise.resolve());
jest.mock('@/services/notification-scheduler', () => ({
  registerNotificationCategory: () => mockRegister(),
}));

const mockOpenSettings = jest.fn();
jest.mock('@/services/system', () => ({
  openSystemSettings: () => mockOpenSettings(),
  getAppVersion: () => '1.2.3 (45)',
}));

describe('useSettingsViewModel', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => {
    jest.clearAllMocks();
    mockAlarmSupported.mockReturnValue(true);
    mockGetPermission.mockResolvedValue('granted');
    updateSettings(DEFAULT_SETTINGS);
  });

  it('setLanguage persists, switches i18n and re-registers notification text', async () => {
    const { result } = await renderHook(() => useSettingsViewModel());
    await act(async () => result.current.setLanguage('el'));
    expect(getSettings().language).toBe('el');
    expect(i18next.language).toBe('el');
    expect(mockRegister).toHaveBeenCalled();
    await act(async () => result.current.setLanguage('en'));
    expect(i18next.language).toBe('en');
  });

  it('persists theme, default alert mode and snooze', async () => {
    const { result } = await renderHook(() => useSettingsViewModel());
    await act(() => result.current.setTheme('dark'));
    await act(() => result.current.setDefaultAlertMode('both'));
    await act(() => result.current.setDefaultSnooze(30));
    expect(getSettings()).toMatchObject({ theme: 'dark', defaultAlertMode: 'both', defaultSnoozeMinutes: 30 });
    expect(result.current.settings.theme).toBe('dark');
  });

  it('hides alarm options when unsupported and shows notification as the effective default', async () => {
    mockAlarmSupported.mockReturnValue(false);
    const { result } = await renderHook(() => useSettingsViewModel());
    expect(result.current.alertModeOptions).toEqual(['notification']);
    expect(result.current.settings.defaultAlertMode).toBe('notification');
    expect(getSettings().defaultAlertMode).toBe('alarm'); // storage untouched
  });

  it('offers all modes when alarms are supported', async () => {
    const { result } = await renderHook(() => useSettingsViewModel());
    expect(result.current.alertModeOptions).toEqual(['alarm', 'notification', 'both']);
  });

  it('exposes permission, refreshes on foreground, version and policy url', async () => {
    mockGetPermission.mockResolvedValue('denied');
    let onChange: (s: string) => void = () => undefined;
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_e, cb) => {
      onChange = cb as (s: string) => void;
      return { remove: jest.fn() };
    });
    const { result } = await renderHook(() => useSettingsViewModel());
    await waitFor(() => expect(result.current.notificationPermission).toBe('denied'));
    mockGetPermission.mockResolvedValue('granted');
    await act(async () => onChange('active'));
    await waitFor(() => expect(result.current.notificationPermission).toBe('granted'));
    expect(result.current.version).toBe('1.2.3 (45)');
    expect(result.current.privacyPolicyUrl).toMatch(/^https:/);
    result.current.openSystemSettings();
    expect(mockOpenSettings).toHaveBeenCalled();
    spy.mockRestore();
  });
});
