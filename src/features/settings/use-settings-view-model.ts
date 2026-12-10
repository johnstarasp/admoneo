import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

import { isDiagnosticsSmokeBuild, privacyPolicyUrl } from '@/config';
import { getSettings, updateSettings, useSettings, type Settings } from '@/data/settings';
import type { AlertMode, SnoozeMinutes } from '@/domain/types';
import { useNow } from '@/hooks/use-now';
import { setLanguage as applyLanguage, useT, type LanguagePreference } from '@/i18n';
import { formatAgo } from '@/i18n/format';
import { useLocale } from '@/i18n/use-locale';
import {
  getAlarmAvailability,
  isAlarmKitSupported,
  openAlarmSettings,
  type AlarmAuthorization,
} from '@/services/alarm-permissions';
import { analytics } from '@/services/analytics';
import { useServices } from '@/services/app-services';
import { useAccount, type AuthProvider } from '@/services/auth/auth-service';
import { crashForSmokeTest } from '@/services/diagnostics';
import { getNotificationPermission, type NotificationPermission } from '@/services/notification-permissions';
import { registerNotificationCategory } from '@/services/notification-scheduler';
import { useSyncState } from '@/services/sync/sync-status';
import { getAppVersion, openNotificationSettings } from '@/services/system';
import { telemetry } from '@/services/telemetry';
import type { ThemePreference } from '@/theme';

const ALL_ALERT_MODES: AlertMode[] = ['alarm', 'notification', 'both'];

/** Owner smoke test of crash reporting; only in EXPO_PUBLIC_DIAGNOSTICS_SMOKE builds. */
export type SmokeTest = {
  sendTestError: () => void;
  /** A native crash is offered only while diagnostics consent is granted. */
  canCrash: boolean;
  crash: () => void;
};

/** The Alarms row: `off` links to the alarm settings; `notAsked` until the first alarm is saved. */
export type AlarmStatus = 'on' | 'off' | 'notAsked' | 'unavailable';

const ALARM_STATUS: Record<AlarmAuthorization, AlarmStatus> = {
  authorized: 'on',
  denied: 'off',
  notDetermined: 'notAsked',
  unsupported: 'unavailable',
};

const sendTestError = () => telemetry.captureException(new Error('smoke test'), { op: 'smoke' });

/** Settings → Account: backup status and the sign-in / sign-out / delete intents. Nothing personal is shown. */
export type AccountViewModel = {
  signedIn: boolean;
  /** "Not backed up", "Backed up · last sync …", "Syncing…" or "Couldn't sync — will retry". */
  status: string;
  /** What the backup holds (reminders, notes, categories), shown under the status while signed in; else null. */
  scope: string | null;
  /** Sign in with Apple is offered (iOS with it available). */
  appleAvailable: boolean;
  /** An account action (sign-in, sign-out, deletion) is running: the others are ignored until it ends. */
  busy: boolean;
  syncing: boolean;
  /** The last account action's failure, ready to show; null when it worked or was cancelled. */
  error: string | null;
  signIn: (provider: AuthProvider) => void;
  syncNow: () => void;
  /** Call after the user confirmed: local reminders stay on the phone. */
  signOut: () => void;
  /** Call after the user confirmed: deletes the backup and the account; local reminders stay. */
  deleteAccount: () => void;
};

export type SettingsViewModel = {
  /** defaultAlertMode is already coerced to a mode this device supports. */
  settings: Settings;
  setTheme: (t: ThemePreference) => void;
  setLanguage: (l: LanguagePreference) => void;
  setDefaultAlertMode: (m: AlertMode) => void;
  setDefaultSnooze: (m: SnoozeMinutes) => void;
  /** Privacy: share anonymous usage + crash reports. Only 'granted' is on. */
  diagnosticsEnabled: boolean;
  setDiagnosticsEnabled: (enabled: boolean) => void;
  /** iOS: the "Lock Screen countdown" switch is offered (Live Activities exist here). */
  lockScreenCountdownSupported: boolean;
  setLockScreenCountdown: (enabled: boolean) => void;
  alertModeOptions: AlertMode[];
  notificationPermission: NotificationPermission;
  /** Refreshed whenever the app returns to the foreground (the user may have changed it in Settings). */
  alarmStatus: AlarmStatus;
  /** The Notifications row: the app's notification settings (iOS), else the app's settings page. */
  openNotificationSettings: () => void;
  /** The Alarms row's "Off — Open Settings": the screen for what is off (Android), else app settings. */
  openAlarmSettings: () => void;
  /** The privacy policy in the current app language. */
  privacyPolicyUrl: string;
  version: string;
  smokeTest: SmokeTest | null;
  account: AccountViewModel;
};

/**
 * One account action at a time, app-wide: leaving and reopening Settings mid-deletion must not start
 * another. Its outcome (an error message key) lives here too, so a Settings reopened before the action
 * ends still shows a failure.
 */
type AccountActionState = { running: boolean; errorKey: string | null };
let accountAction: AccountActionState = { running: false, errorKey: null };
const accountActionListeners = new Set<() => void>();
function setAccountAction(patch: Partial<AccountActionState>): void {
  accountAction = { ...accountAction, ...patch };
  for (const l of [...accountActionListeners]) l();
}
function subscribeAccountAction(l: () => void): () => void {
  accountActionListeners.add(l);
  return () => {
    accountActionListeners.delete(l);
  };
}
const getAccountAction = () => accountAction;

function useAccountViewModel(): AccountViewModel {
  const { auth, sync, deleteAccount: removeAccount } = useServices();
  const t = useT();
  const { lang, uses24h } = useLocale();
  const now = useNow(60_000);
  const account = useAccount(auth);
  const { phase, lastSyncAt } = useSyncState();
  const [appleAvailable, setAppleAvailable] = useState(false);
  // errorKey is a message key, so a language change re-translates it.
  const { running: busy, errorKey } = useSyncExternalStore(subscribeAccountAction, getAccountAction, getAccountAction);

  // A shown failure is cleared on leaving Settings; one still to come is kept for the next visit.
  useEffect(
    () => () => {
      if (!accountAction.running) setAccountAction({ errorKey: null });
    },
    [],
  );

  useEffect(() => {
    let alive = true;
    auth.isAppleAvailable().then((available) => {
      if (alive) setAppleAvailable(available);
    });
    return () => {
      alive = false;
    };
  }, [auth]);

  /**
   * Runs one account action at a time. It resolves to an error message key (or null when it worked or
   * was cancelled); a rejection (none expected) is reported and shown as `failKey`.
   */
  const runExclusive = useCallback(
    (failKey: string, action: () => Promise<string | null>) => {
      // Checked synchronously: two taps in one frame must not start two actions (e.g. two deletions).
      if (accountAction.running) return;
      setAccountAction({ running: true, errorKey: null });
      void action()
        .catch((e: unknown) => {
          telemetry.captureException(e, { op: 'settings.account' });
          return failKey;
        })
        .then((key) => setAccountAction({ running: false, errorKey: key }));
    },
    [],
  );

  const signIn = useCallback(
    (provider: AuthProvider) =>
      runExclusive('account.signInFailed', async () =>
        (await auth.signIn(provider)) === 'failed' ? 'account.signInFailed' : null,
      ),
    [auth, runExclusive],
  );
  const signOut = useCallback(
    () =>
      runExclusive('account.signOutFailed', async () => {
        await auth.signOut(); // never rejects; still signed in means it didn't happen
        return auth.current() === null ? null : 'account.signOutFailed';
      }),
    [auth, runExclusive],
  );
  const deleteAccount = useCallback(
    () =>
      runExclusive('account.deleteFailed', async () =>
        (await removeAccount()) === 'failed' ? 'account.deleteFailed' : null,
      ),
    [removeAccount, runExclusive],
  );
  const syncNow = useCallback(() => void sync.syncNow(), [sync]);

  const signedIn = account !== null;
  let status: string;
  if (!signedIn) status = t('account.notBackedUp');
  else if (phase === 'syncing') status = t('account.syncing');
  else if (phase === 'error') status = t('account.syncError');
  else if (lastSyncAt === null) status = t('account.notBackedUp');
  else status = t('account.backedUp', { when: formatAgo(lastSyncAt, now, lang, uses24h, t) });

  return {
    signedIn,
    status,
    scope: signedIn ? t('account.scope') : null,
    appleAvailable,
    busy,
    syncing: phase === 'syncing',
    error: errorKey === null ? null : t(errorKey),
    signIn,
    syncNow,
    signOut,
    deleteAccount,
  };
}

export function useSettingsViewModel(): SettingsViewModel {
  const stored = useSettings();
  const { service, countdown } = useServices();
  const account = useAccountViewModel();
  const { lang } = useLocale();
  // Scheduled alarms carry their labels (both platforms) and colours (Android only): re-plan so they follow a change.
  const replan = useCallback(() => {
    service.refresh().catch((e: unknown) => telemetry.captureException(e, { op: 'settings.replan' }));
  }, [service]);
  const replanColours = useCallback(() => {
    if (Platform.OS === 'android') replan();
  }, [replan]);
  const [notificationPermission, setPermission] = useState<NotificationPermission>('undetermined');
  const [alarmStatus, setAlarmStatus] = useState<AlarmStatus>(() => ALARM_STATUS[getAlarmAvailability()]);

  // Alarms themselves (iOS 26+ AlarmKit, Android 8+), not the permission: the default may be Alarm even while alarms are off.
  const alertModeOptions = useMemo<AlertMode[]>(
    () => (isAlarmKitSupported() ? ALL_ALERT_MODES : ['notification']),
    [],
  );

  const settings = useMemo<Settings>(
    () =>
      alertModeOptions.includes(stored.defaultAlertMode)
        ? stored
        : { ...stored, defaultAlertMode: 'notification' },
    [stored, alertModeOptions],
  );

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      setAlarmStatus(ALARM_STATUS[getAlarmAvailability()]);
      getNotificationPermission().then(
        (p) => {
          if (alive) setPermission(p);
        },
        () => undefined,
      );
    };
    refresh();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  // setting_changed counts real changes only, not re-selecting the current value.
  const setTheme = useCallback((theme: ThemePreference) => {
    const changed = getSettings().theme !== theme;
    updateSettings({ theme });
    if (changed) {
      analytics.event('setting_changed', { setting: 'theme', value: theme });
      replanColours();
    }
  }, [replanColours]);
  const setLanguage = useCallback((language: LanguagePreference) => {
    const changed = getSettings().language !== language;
    updateSettings({ language });
    if (changed) analytics.event('setting_changed', { setting: 'language', value: language });
    // The root layout also reacts to the setting; switching here first lets the
    // notification action titles / channel name be re-registered in the new language.
    applyLanguage(language);
    void registerNotificationCategory();
    if (changed) replan();
  }, [replan]);
  const setDefaultAlertMode = useCallback((defaultAlertMode: AlertMode) => {
    const changed = getSettings().defaultAlertMode !== defaultAlertMode;
    // Spec §90: the sheet remembers the last choice, but a default picked here wins for the next new
    // reminder, so the remembered choice is cleared (the sheet starts remembering again after that save).
    updateSettings({ defaultAlertMode, lastAlertMode: null });
    if (changed) analytics.event('setting_changed', { setting: 'default_alert_mode', value: defaultAlertMode });
  }, []);
  const setDefaultSnooze = useCallback((defaultSnoozeMinutes: SnoozeMinutes) => {
    const changed = getSettings().defaultSnoozeMinutes !== defaultSnoozeMinutes;
    updateSettings({ defaultSnoozeMinutes });
    if (changed) analytics.event('setting_changed', { setting: 'default_snooze', value: defaultSnoozeMinutes });
  }, []);
  const setDiagnosticsEnabled = useCallback((enabled: boolean) => {
    // The root layout applies it to Crashlytics + Analytics and, on a grant, logs it once collection is on.
    updateSettings({ diagnosticsConsent: enabled ? 'granted' : 'denied' });
  }, []);

  const setLockScreenCountdown = useCallback((lockScreenCountdown: boolean) => {
    const changed = getSettings().lockScreenCountdown !== lockScreenCountdown;
    updateSettings({ lockScreenCountdown });
    if (changed) {
      analytics.event('setting_changed', { setting: 'lock_screen_countdown', value: lockScreenCountdown ? 'on' : 'off' });
    }
  }, []);

  const canCrash = stored.diagnosticsConsent === 'granted';
  const smokeTest = useMemo<SmokeTest | null>(
    () => (isDiagnosticsSmokeBuild() ? { sendTestError, canCrash, crash: crashForSmokeTest } : null),
    [canCrash],
  );

  return {
    settings,
    setTheme,
    setLanguage,
    setDefaultAlertMode,
    setDefaultSnooze,
    diagnosticsEnabled: stored.diagnosticsConsent === 'granted',
    setDiagnosticsEnabled,
    lockScreenCountdownSupported: countdown.supported,
    setLockScreenCountdown,
    alertModeOptions,
    notificationPermission,
    alarmStatus,
    openNotificationSettings,
    openAlarmSettings,
    privacyPolicyUrl: privacyPolicyUrl(lang),
    version: getAppVersion(),
    smokeTest,
    account,
  };
}
