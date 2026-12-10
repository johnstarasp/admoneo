import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AppState, Platform } from 'react-native';
import i18next from 'i18next';

import { PRIVACY_POLICY_URL, SITE_BASE_URL } from '@/config';
import { DEFAULT_SETTINGS, getSettings, updateSettings } from '@/data/settings';
import { initI18n } from '@/i18n';
import el from '@/i18n/locales/el.json';
import en from '@/i18n/locales/en.json';
import { setSyncState } from '@/services/sync/sync-status';
import { telemetry } from '@/services/telemetry';
import { loggedEvents } from '@test/support/analytics-guard';

import { useSettingsViewModel } from '../use-settings-view-model';

const mockAlarmSupported = jest.fn(() => true);
const mockRefresh = jest.fn(() => Promise.resolve());
let mockAccount: { provider: 'apple' | 'google' } | null = null;
const mockAuthListeners = new Set<() => void>();
const setMockAccount = (a: typeof mockAccount) => {
  mockAccount = a;
  mockAuthListeners.forEach((l) => l());
};
const mockAuth = {
  current: jest.fn(() => mockAccount),
  subscribe: (l: () => void) => {
    mockAuthListeners.add(l);
    return () => void mockAuthListeners.delete(l);
  },
  isAppleAvailable: jest.fn(() => Promise.resolve(true)),
  signIn: jest.fn<Promise<string>, [string]>(),
  signOut: jest.fn<Promise<void>, []>(),
};
const mockSync = { syncNow: jest.fn(() => Promise.resolve('synced')) };
const mockDeleteAccount = jest.fn<Promise<string>, []>();
const mockServices = {
  service: { refresh: mockRefresh },
  scheduler: { isAlarmSupported: mockAlarmSupported },
  auth: mockAuth,
  sync: mockSync,
  deleteAccount: () => mockDeleteAccount(),
  countdown: { supported: true, start: jest.fn(), stop: jest.fn() },
};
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
const mockOpenNotificationSettings = jest.fn();
jest.mock('@/services/system', () => ({
  openSystemSettings: () => mockOpenSettings(),
  openNotificationSettings: () => mockOpenNotificationSettings(),
  getAppVersion: () => '1.2.3 (45)',
}));

// Every AppState listener (the permission refresh and the account's clock), to fire 'active' by hand.
// Installed once and never restored: AppState.addEventListener is already a jest mock, which restoring would blank.
const appStateListeners: ((s: string) => void)[] = [];
jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, cb) => {
  appStateListeners.push(cb as (s: string) => void);
  return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
});

describe('useSettingsViewModel', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => {
    jest.clearAllMocks();
    appStateListeners.length = 0;
    mockAlarmSupported.mockReturnValue(true);
    mockAlarmKitSupported.mockReturnValue(true);
    mockAlarmAvailability.mockReturnValue('authorized');
    mockGetPermission.mockResolvedValue('granted');
    updateSettings(DEFAULT_SETTINGS);
    mockAccount = null;
    mockAuth.isAppleAvailable.mockResolvedValue(true);
    setSyncState({ phase: 'off', lastSyncAt: null });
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

  it('links the privacy policy in the app language', async () => {
    const { result } = await renderHook(() => useSettingsViewModel());
    await act(async () => result.current.setLanguage('en'));
    expect(result.current.privacyPolicyUrl).toBe(PRIVACY_POLICY_URL);
    await act(async () => result.current.setLanguage('el'));
    expect(result.current.privacyPolicyUrl).toBe(`${SITE_BASE_URL}el/privacy/`);
    await act(async () => result.current.setLanguage('en'));
  });

  it('re-plans alerts on Android when the language or theme changes (alarm labels and colours), not on a re-select', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const { result } = await renderHook(() => useSettingsViewModel());
    await act(async () => result.current.setLanguage('el'));
    await act(async () => result.current.setTheme('dark'));
    expect(mockRefresh).toHaveBeenCalledTimes(2);
    await act(async () => result.current.setTheme('dark'));
    await act(async () => result.current.setDefaultSnooze(30));
    expect(mockRefresh).toHaveBeenCalledTimes(2);
    await act(async () => result.current.setLanguage('en'));
  });

  it('re-plans on iOS only for a language change (AlarmKit alarms carry no colours)', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const { result } = await renderHook(() => useSettingsViewModel());
    await act(async () => result.current.setTheme('dark'));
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

  it('choosing a default alert clears the remembered last choice, so the next new reminder uses it', async () => {
    updateSettings({ defaultAlertMode: 'notification', lastAlertMode: 'alarm' });
    const { result } = await renderHook(() => useSettingsViewModel());
    await act(() => result.current.setDefaultAlertMode('both'));
    expect(getSettings()).toMatchObject({ defaultAlertMode: 'both', lastAlertMode: null });

    // Re-selecting the shown default also means "use this": the stale last choice goes.
    updateSettings({ lastAlertMode: 'alarm' });
    await act(() => result.current.setDefaultAlertMode('both'));
    expect(getSettings().lastAlertMode).toBeNull();
  });

  it('hides alarm options when unsupported and shows notification as the effective default', async () => {
    mockAlarmKitSupported.mockReturnValue(false);
    mockAlarmAvailability.mockReturnValue('unsupported');
    updateSettings({ defaultAlertMode: 'alarm' });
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
    mockAlarmAvailability.mockReturnValue('denied');
    const { result } = await renderHook(() => useSettingsViewModel());
    expect(result.current.alarmStatus).toBe('off');
    mockAlarmAvailability.mockReturnValue('authorized');
    await act(async () => appStateListeners.forEach((l) => l('active')));
    await waitFor(() => expect(result.current.alarmStatus).toBe('on'));
  });

  it('logs setting_changed with the setting and its enum value', async () => {
    updateSettings({ diagnosticsConsent: 'granted' });
    const { result } = await renderHook(() => useSettingsViewModel());
    await act(() => result.current.setTheme('dark'));
    await act(() => result.current.setLanguage('el'));
    await act(() => result.current.setDefaultAlertMode('both'));
    await act(() => result.current.setDefaultSnooze(15));
    expect(loggedEvents()).toEqual([
      ['setting_changed', { setting: 'theme', value: 'dark' }],
      ['setting_changed', { setting: 'language', value: 'el' }],
      ['setting_changed', { setting: 'default_alert_mode', value: 'both' }],
      ['setting_changed', { setting: 'default_snooze', value: 15 }],
    ]);
    await act(async () => result.current.setLanguage('en'));
  });

  it('persists the Lock Screen countdown switch and logs only real changes', async () => {
    updateSettings({ ...DEFAULT_SETTINGS, diagnosticsConsent: 'granted' });
    const { result } = await renderHook(() => useSettingsViewModel());
    expect(result.current.lockScreenCountdownSupported).toBe(true);
    await act(() => result.current.setLockScreenCountdown(true));
    await act(() => result.current.setLockScreenCountdown(false));
    expect(result.current.settings.lockScreenCountdown).toBe(false);
    expect(loggedEvents()).toEqual([['setting_changed', { setting: 'lock_screen_countdown', value: 'off' }]]);
  });

  it('does not log setting_changed when the same value is re-selected', async () => {
    updateSettings({ ...DEFAULT_SETTINGS, theme: 'dark', language: 'en', defaultAlertMode: 'both', defaultSnoozeMinutes: 15 });
    const { result } = await renderHook(() => useSettingsViewModel());
    await act(() => result.current.setTheme('dark'));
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
    const onChange = (s: string) => appStateListeners.forEach((l) => l(s));
    const { result } = await renderHook(() => useSettingsViewModel());
    await waitFor(() => expect(result.current.notificationPermission).toBe('denied'));
    mockGetPermission.mockResolvedValue('granted');
    await act(async () => onChange('active'));
    await waitFor(() => expect(result.current.notificationPermission).toBe('granted'));
    expect(result.current.version).toBe('1.2.3 (45)');
    expect(result.current.privacyPolicyUrl).toMatch(/^https:/);
    // The Notifications row opens the app's notification settings (iOS), not the plain openSettings.
    result.current.openNotificationSettings();
    expect(mockOpenNotificationSettings).toHaveBeenCalledTimes(1);
    expect(mockOpenSettings).not.toHaveBeenCalled();
    result.current.openAlarmSettings();
    expect(mockOpenAlarmSettings).toHaveBeenCalledTimes(1);
  });

  describe('account', () => {
    /** A promise the test settles by hand, to look at the view model mid-action. */
    function deferred<T>() {
      let resolve: (v: T) => void = () => undefined;
      const promise = new Promise<T>((r) => (resolve = r));
      return { promise, resolve };
    }

    it('signed out: Not backed up, Apple offered when available', async () => {
      const { result } = await renderHook(() => useSettingsViewModel());
      await waitFor(() => expect(result.current.account.appleAvailable).toBe(true));
      expect(result.current.account.signedIn).toBe(false);
      expect(result.current.account.status).toBe(en.account.notBackedUp);
      expect(result.current.account.scope).toBeNull();
      expect(result.current.account.error).toBeNull();
    });

    it('hides Apple when it is not available', async () => {
      mockAuth.isAppleAvailable.mockResolvedValue(false);
      const { result } = await renderHook(() => useSettingsViewModel());
      await waitFor(() => expect(mockAuth.isAppleAvailable).toHaveBeenCalled());
      await act(async () => undefined);
      expect(result.current.account.appleAvailable).toBe(false);
    });

    it('signed in: the status follows the sync state', async () => {
      jest.useFakeTimers({ now: new Date(2026, 11, 4, 12, 0).getTime(), doNotFake: ['nextTick', 'setImmediate'] });
      try {
        mockAccount = { provider: 'google' };
        const { result } = await renderHook(() => useSettingsViewModel());
        expect(result.current.account.signedIn).toBe(true);
        expect(result.current.account.scope).toBe(en.account.scope);
        await act(async () => setSyncState({ phase: 'idle', lastSyncAt: Date.now() - 5 * 60_000 }));
        expect(result.current.account.status).toBe('Backed up · last sync 5 min ago');
        await act(async () => setSyncState({ phase: 'idle', lastSyncAt: Date.now() - 10_000 }));
        expect(result.current.account.status).toBe('Backed up · last sync just now');
        await act(async () => setSyncState({ phase: 'syncing' }));
        expect(result.current.account.status).toBe(en.account.syncing);
        expect(result.current.account.syncing).toBe(true);
        await act(async () => setSyncState({ phase: 'error' }));
        expect(result.current.account.status).toBe(en.account.syncError);
        expect(result.current.account.syncing).toBe(false);
        await act(async () => setSyncState({ phase: 'off', lastSyncAt: null }));
        expect(result.current.account.status).toBe(en.account.notBackedUp); // nothing synced yet
      } finally {
        jest.useRealTimers(); // also when an assertion fails
      }
    });

    it('follows sign-in and sign-out from auth', async () => {
      const { result } = await renderHook(() => useSettingsViewModel());
      await act(async () => setMockAccount({ provider: 'apple' }));
      expect(result.current.account.signedIn).toBe(true);
      await act(async () => setMockAccount(null));
      expect(result.current.account.signedIn).toBe(false);
    });

    it('Sync now syncs', async () => {
      mockAccount = { provider: 'google' };
      const { result } = await renderHook(() => useSettingsViewModel());
      await act(async () => result.current.account.syncNow());
      expect(mockSync.syncNow).toHaveBeenCalledTimes(1);
    });

    it('a failed sign-in shows an error; a cancelled one shows nothing', async () => {
      const { result } = await renderHook(() => useSettingsViewModel());
      mockAuth.signIn.mockResolvedValueOnce('failed');
      await act(async () => result.current.account.signIn('google'));
      expect(mockAuth.signIn).toHaveBeenCalledWith('google');
      expect(result.current.account.error).toBe(en.account.signInFailed);
      mockAuth.signIn.mockResolvedValueOnce('cancelled');
      await act(async () => result.current.account.signIn('apple'));
      expect(result.current.account.error).toBeNull();
    });

    it('is busy during sign-in and ignores other account actions meanwhile', async () => {
      const pending = deferred<string>();
      mockAuth.signIn.mockReturnValueOnce(pending.promise);
      const { result } = await renderHook(() => useSettingsViewModel());
      await act(async () => result.current.account.signIn('apple'));
      expect(result.current.account.busy).toBe(true);
      await act(async () => {
        result.current.account.signIn('google');
        result.current.account.deleteAccount();
        result.current.account.signOut();
      });
      expect(mockAuth.signIn).toHaveBeenCalledTimes(1);
      expect(mockDeleteAccount).not.toHaveBeenCalled();
      expect(mockAuth.signOut).not.toHaveBeenCalled();
      await act(async () => {
        setMockAccount({ provider: 'apple' });
        pending.resolve('signedIn');
      });
      expect(result.current.account.busy).toBe(false);
      expect(result.current.account.error).toBeNull();
    });

    it('sign-out that did not happen (still signed in) shows an error', async () => {
      mockAccount = { provider: 'google' };
      mockAuth.signOut.mockResolvedValueOnce(undefined); // silent failure: still signed in
      const { result } = await renderHook(() => useSettingsViewModel());
      await act(async () => result.current.account.signOut());
      expect(result.current.account.error).toBe(en.account.signOutFailed);
      expect(result.current.account.signedIn).toBe(true);

      mockAuth.signOut.mockImplementationOnce(async () => setMockAccount(null));
      await act(async () => result.current.account.signOut());
      expect(result.current.account.error).toBeNull();
      expect(result.current.account.signedIn).toBe(false);
    });

    it('deleting runs once at a time, shows progress, and reports a failure', async () => {
      mockAccount = { provider: 'apple' };
      const pending = deferred<string>();
      mockDeleteAccount.mockReturnValueOnce(pending.promise);
      const { result } = await renderHook(() => useSettingsViewModel());
      await act(async () => result.current.account.deleteAccount());
      expect(result.current.account.busy).toBe(true);
      await act(async () => {
        result.current.account.deleteAccount();
        result.current.account.signOut();
      });
      expect(mockDeleteAccount).toHaveBeenCalledTimes(1);
      expect(mockAuth.signOut).not.toHaveBeenCalled();
      await act(async () => pending.resolve('failed'));
      expect(result.current.account.busy).toBe(false);
      expect(result.current.account.error).toBe(en.account.deleteFailed);

      mockDeleteAccount.mockResolvedValueOnce('cancelled');
      await act(async () => result.current.account.deleteAccount());
      expect(result.current.account.error).toBeNull();

      mockDeleteAccount.mockImplementationOnce(async () => {
        setMockAccount(null);
        return 'deleted';
      });
      await act(async () => result.current.account.deleteAccount());
      expect(result.current.account.error).toBeNull();
      expect(result.current.account.signedIn).toBe(false);
    });

    it('a deletion still running when Settings is reopened keeps every account action disabled', async () => {
      mockAccount = { provider: 'apple' };
      const pending = deferred<string>();
      mockDeleteAccount.mockReturnValueOnce(pending.promise);
      const first = await renderHook(() => useSettingsViewModel());
      await act(async () => first.result.current.account.deleteAccount());
      await first.unmount();
      const again = await renderHook(() => useSettingsViewModel());
      expect(again.result.current.account.busy).toBe(true);
      await act(async () => again.result.current.account.deleteAccount());
      expect(mockDeleteAccount).toHaveBeenCalledTimes(1);
      await act(async () => pending.resolve('deleted'));
      expect(again.result.current.account.busy).toBe(false);
    });

    it('a deletion that fails after Settings was closed shows its failure on the next visit, once', async () => {
      mockAccount = { provider: 'apple' };
      const pending = deferred<string>();
      mockDeleteAccount.mockReturnValueOnce(pending.promise);
      const first = await renderHook(() => useSettingsViewModel());
      await act(async () => first.result.current.account.deleteAccount());
      await first.unmount();
      await act(async () => pending.resolve('failed'));
      const again = await renderHook(() => useSettingsViewModel());
      expect(again.result.current.account.busy).toBe(false);
      expect(again.result.current.account.error).toBe(en.account.deleteFailed);
      await again.unmount();
      const later = await renderHook(() => useSettingsViewModel());
      expect(later.result.current.account.error).toBeNull();
    });

    it('re-translates a shown error when the language changes', async () => {
      mockAuth.signIn.mockResolvedValueOnce('failed');
      const { result } = await renderHook(() => useSettingsViewModel());
      await act(async () => result.current.account.signIn('google'));
      await act(async () => result.current.setLanguage('el'));
      expect(result.current.account.error).toBe(el.account.signInFailed);
      await act(async () => result.current.setLanguage('en'));
      expect(result.current.account.error).toBe(en.account.signInFailed);
    });

    it('an unexpected rejection is reported, shown as a failure, and frees the buttons', async () => {
      mockAccount = { provider: 'google' };
      const capture = jest.spyOn(telemetry, 'captureException').mockImplementation(() => undefined);
      mockDeleteAccount.mockRejectedValueOnce(new Error('kv store'));
      const { result } = await renderHook(() => useSettingsViewModel());
      await act(async () => result.current.account.deleteAccount());
      expect(capture).toHaveBeenCalledWith(expect.any(Error), { op: 'settings.account' });
      expect(result.current.account.busy).toBe(false);
      expect(result.current.account.error).toBe(en.account.deleteFailed);
      capture.mockRestore();
    });

    it('logs no analytics of its own (auth already counts sign-in, sign-out and deletion)', async () => {
      updateSettings({ diagnosticsConsent: 'granted' });
      mockAuth.signIn.mockResolvedValueOnce('failed');
      const { result } = await renderHook(() => useSettingsViewModel());
      await act(async () => result.current.account.signIn('google'));
      expect(loggedEvents()).toEqual([]);
    });
  });
});
