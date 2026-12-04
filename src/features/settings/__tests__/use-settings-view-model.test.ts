import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AppState, Platform } from 'react-native';
import i18next from 'i18next';

import { DEFAULT_SETTINGS, getSettings, updateSettings } from '@/data/settings';
import { initI18n } from '@/i18n';
import { telemetry } from '@/services/telemetry';
import { loggedEvents } from '@test/support/analytics-guard';

import { useSettingsViewModel } from '../use-settings-view-model';

const mockAlarmSupported = jest.fn(() => true);
const mockRefresh = jest.fn(() => Promise.resolve());
const mockServices = { service: { refresh: mockRefresh }, scheduler: { isAlarmSupported: mockAlarmSupported } };
jest.mock('@/services/app-services', () => ({ useServices: () => mockServices }));

const mockAlarmKitSupported = jest.fn(() => true);
const mockAlarmAvailability = jest.fn<string, []>(() => 'authorized');
const mockOpenAlarmSettings = jest.fn();
jest.mock('@/services/alarm-permissions', () => ({
  isAlarmKitSupported: () => mockAlarmKitSupported(),
  getAlarmAvailability: () => mockAlarmAvailability(),
  openAlarmSettings: () => mockOpenAlarmSettings(),
}));

const mockGetPermission = jest.fn<Promise<string>, []>();
jest.mock('@/services/notification-permissions', () => ({
  getNotificationPermission: () => mockGetPermission(),
}));

const mockRegister = jest.fn(() => Promise.resolve());
jest.mock('@/services/notification-scheduler', () => ({
  registerNotificationCategory: () => mockRegister(),
}));

const mockCrash = jest.fn();
jest.mock('@/services/diagnostics', () => ({ crashForSmokeTest: () => mockCrash() }));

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
    mockAlarmKitSupported.mockReturnValue(true);
    mockAlarmAvailability.mockReturnValue('authorized');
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

  it('re-plans alerts on Android when the language, theme or palette changes (alarm labels and colours), not on a re-select', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const { result } = await renderHook(() => useSettingsViewModel());
    await act(async () => result.current.setLanguage('el'));
    await act(async () => result.current.setTheme('dark'));
    await act(async () => result.current.setPalette('orange'));
    expect(mockRefresh).toHaveBeenCalledTimes(3);
    await act(async () => result.current.setPalette('orange'));
    await act(async () => result.current.setDefaultSnooze(30));
    expect(mockRefresh).toHaveBeenCalledTimes(3);
    await act(async () => result.current.setLanguage('en'));
  });

  it('re-plans on iOS only for a language change (AlarmKit alarms carry no colours)', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const { result } = await renderHook(() => useSettingsViewModel());
    await act(async () => result.current.setTheme('dark'));
    await act(async () => result.current.setPalette('orange'));
    expect(mockRefresh).not.toHaveBeenCalled();
    await act(async () => result.current.setLanguage('el'));
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    await act(async () => result.current.setLanguage('en'));
  });

  it('persists theme, default alert mode and snooze', async () => {
    const { result } = await renderHook(() => useSettingsViewModel());
    await act(() => result.current.setTheme('dark'));
    await act(() => result.current.setDefaultAlertMode('both'));
    await act(() => result.current.setDefaultSnooze(30));
    expect(getSettings()).toMatchObject({ theme: 'dark', defaultAlertMode: 'both', defaultSnoozeMinutes: 30 });
    expect(result.current.settings.theme).toBe('dark');
  });

  it('defaults to the periwinkle palette and persists a change', async () => {
    const { result } = await renderHook(() => useSettingsViewModel());
    expect(result.current.settings.palette).toBe('periwinkle');
    await act(() => result.current.setPalette('orange'));
    expect(getSettings().palette).toBe('orange');
    expect(result.current.settings.palette).toBe('orange');
    await act(() => result.current.setPalette('periwinkle'));
    expect(getSettings().palette).toBe('periwinkle');
  });

  it('hides alarm options when unsupported and shows notification as the effective default', async () => {
    mockAlarmKitSupported.mockReturnValue(false);
    mockAlarmAvailability.mockReturnValue('unsupported');
    const { result } = await renderHook(() => useSettingsViewModel());
    expect(result.current.alertModeOptions).toEqual(['notification']);
    expect(result.current.settings.defaultAlertMode).toBe('notification');
    expect(getSettings().defaultAlertMode).toBe('alarm'); // storage untouched
  });

  it('offers all modes when alarms are supported', async () => {
    const { result } = await renderHook(() => useSettingsViewModel());
    expect(result.current.alertModeOptions).toEqual(['alarm', 'notification', 'both']);
  });

  it('offers Alarm/Both whenever AlarmKit exists, even with alarms denied', async () => {
    mockAlarmSupported.mockReturnValue(false); // composite: denied
    mockAlarmAvailability.mockReturnValue('denied');
    updateSettings({ defaultAlertMode: 'both' });
    const { result } = await renderHook(() => useSettingsViewModel());
    expect(result.current.alertModeOptions).toEqual(['alarm', 'notification', 'both']);
    expect(result.current.settings.defaultAlertMode).toBe('both');
  });

  it.each([
    ['authorized', 'on'],
    ['denied', 'off'],
    ['notDetermined', 'notAsked'],
    ['unsupported', 'unavailable'],
  ] as const)('alarm status: %s → %s', async (availability, status) => {
    mockAlarmAvailability.mockReturnValue(availability);
    const { result } = await renderHook(() => useSettingsViewModel());
    expect(result.current.alarmStatus).toBe(status);
  });

  it('refreshes the alarm status when the app returns to the foreground', async () => {
    const listeners: ((s: string) => void)[] = [];
    // Once only: AppState.addEventListener is already a jest mock, which restoring would blank.
    jest.spyOn(AppState, 'addEventListener').mockImplementationOnce((_type, cb) => {
      listeners.push(cb as (s: string) => void);
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    mockAlarmAvailability.mockReturnValue('denied');
    const { result } = await renderHook(() => useSettingsViewModel());
    expect(result.current.alarmStatus).toBe('off');
    mockAlarmAvailability.mockReturnValue('authorized');
    await act(async () => listeners.forEach((l) => l('active')));
    await waitFor(() => expect(result.current.alarmStatus).toBe('on'));
  });

  it('logs setting_changed with the setting and its enum value', async () => {
    updateSettings({ diagnosticsConsent: 'granted' });
    const { result } = await renderHook(() => useSettingsViewModel());
    await act(() => result.current.setTheme('dark'));
    await act(() => result.current.setPalette('orange'));
    await act(() => result.current.setLanguage('el'));
    await act(() => result.current.setDefaultAlertMode('both'));
    await act(() => result.current.setDefaultSnooze(15));
    expect(loggedEvents()).toEqual([
      ['setting_changed', { setting: 'theme', value: 'dark' }],
      ['setting_changed', { setting: 'palette', value: 'orange' }],
      ['setting_changed', { setting: 'language', value: 'el' }],
      ['setting_changed', { setting: 'default_alert_mode', value: 'both' }],
      ['setting_changed', { setting: 'default_snooze', value: 15 }],
    ]);
    await act(async () => result.current.setLanguage('en'));
  });

  it('does not log setting_changed when the same value is re-selected', async () => {
    updateSettings({ ...DEFAULT_SETTINGS, theme: 'dark', palette: 'orange', language: 'en', defaultAlertMode: 'both', defaultSnoozeMinutes: 15 });
    const { result } = await renderHook(() => useSettingsViewModel());
    await act(() => result.current.setTheme('dark'));
    await act(() => result.current.setPalette('orange'));
    await act(() => result.current.setLanguage('en'));
    await act(() => result.current.setDefaultAlertMode('both'));
    await act(() => result.current.setDefaultSnooze(15));
    expect(loggedEvents()).toEqual([]);
  });

  describe('diagnostics smoke test', () => {
    const env = process.env.EXPO_PUBLIC_DIAGNOSTICS_SMOKE;
    afterEach(() => {
      process.env.EXPO_PUBLIC_DIAGNOSTICS_SMOKE = env;
    });

    it('is hidden in normal builds', async () => {
      delete process.env.EXPO_PUBLIC_DIAGNOSTICS_SMOKE;
      const { result } = await renderHook(() => useSettingsViewModel());
      expect(result.current.smokeTest).toBeNull();
    });

    it('with EXPO_PUBLIC_DIAGNOSTICS_SMOKE=1, sends a test error and offers a crash only with consent', async () => {
      process.env.EXPO_PUBLIC_DIAGNOSTICS_SMOKE = '1';
      const capture = jest.spyOn(telemetry, 'captureException').mockImplementation(() => undefined);
      const { result } = await renderHook(() => useSettingsViewModel());
      expect(result.current.smokeTest?.canCrash).toBe(false);
      result.current.smokeTest?.sendTestError();
      expect(capture).toHaveBeenCalledWith(expect.objectContaining({ message: 'smoke test' }), { op: 'smoke' });
      await act(async () => updateSettings({ diagnosticsConsent: 'granted' }));
      expect(result.current.smokeTest?.canCrash).toBe(true);
      result.current.smokeTest?.crash();
      expect(mockCrash).toHaveBeenCalledTimes(1);
      capture.mockRestore();
    });
  });

  it('the Privacy toggle flips diagnostics consent', async () => {
    const { result } = await renderHook(() => useSettingsViewModel());
    expect(result.current.diagnosticsEnabled).toBe(false); // 'unknown' is off
    await act(() => result.current.setDiagnosticsEnabled(true));
    expect(getSettings().diagnosticsConsent).toBe('granted');
    expect(result.current.diagnosticsEnabled).toBe(true);
    await act(() => result.current.setDiagnosticsEnabled(false));
    expect(getSettings().diagnosticsConsent).toBe('denied');
    expect(result.current.diagnosticsEnabled).toBe(false);
    expect(loggedEvents()).toEqual([]); // the root layout logs the grant once collection is on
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
    result.current.openAlarmSettings();
    expect(mockOpenAlarmSettings).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});
