import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { isDiagnosticsSmokeBuild, PRIVACY_POLICY_URL } from '@/config';
import { getSettings, updateSettings, useSettings, type Settings } from '@/data/settings';
import type { AlertMode, SnoozeMinutes } from '@/domain/types';
import { setLanguage as applyLanguage, type LanguagePreference } from '@/i18n';
import { analytics } from '@/services/analytics';
import { useServices } from '@/services/app-services';
import { crashForSmokeTest } from '@/services/diagnostics';
import { getNotificationPermission, type NotificationPermission } from '@/services/notification-permissions';
import { registerNotificationCategory } from '@/services/notification-scheduler';
import { getAppVersion, openSystemSettings } from '@/services/system';
import { telemetry } from '@/services/telemetry';
import type { PaletteName, ThemePreference } from '@/theme';

const ALL_ALERT_MODES: AlertMode[] = ['alarm', 'notification', 'both'];

/** Owner smoke test of crash reporting; only in EXPO_PUBLIC_DIAGNOSTICS_SMOKE builds. */
export type SmokeTest = {
  sendTestError: () => void;
  /** A native crash is offered only while diagnostics consent is granted. */
  canCrash: boolean;
  crash: () => void;
};

const sendTestError = () => telemetry.captureException(new Error('smoke test'), { op: 'smoke' });

export type SettingsViewModel = {
  /** defaultAlertMode is already coerced to a mode this device supports. */
  settings: Settings;
  setTheme: (t: ThemePreference) => void;
  setPalette: (p: PaletteName) => void;
  setLanguage: (l: LanguagePreference) => void;
  setDefaultAlertMode: (m: AlertMode) => void;
  setDefaultSnooze: (m: SnoozeMinutes) => void;
  /** Privacy: share anonymous usage + crash reports. Only 'granted' is on. */
  diagnosticsEnabled: boolean;
  setDiagnosticsEnabled: (enabled: boolean) => void;
  alertModeOptions: AlertMode[];
  notificationPermission: NotificationPermission;
  openSystemSettings: () => void;
  privacyPolicyUrl: string;
  version: string;
  smokeTest: SmokeTest | null;
};

export function useSettingsViewModel(): SettingsViewModel {
  const stored = useSettings();
  const { scheduler } = useServices();
  const [notificationPermission, setPermission] = useState<NotificationPermission>('undetermined');

  const alertModeOptions = useMemo<AlertMode[]>(
    () => (scheduler.isAlarmSupported() ? ALL_ALERT_MODES : ['notification']),
    [scheduler],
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
    if (changed) analytics.event('setting_changed', { setting: 'theme', value: theme });
  }, []);
  const setPalette = useCallback((palette: PaletteName) => {
    const changed = getSettings().palette !== palette;
    updateSettings({ palette });
    if (changed) analytics.event('setting_changed', { setting: 'palette', value: palette });
  }, []);
  const setLanguage = useCallback((language: LanguagePreference) => {
    const changed = getSettings().language !== language;
    updateSettings({ language });
    if (changed) analytics.event('setting_changed', { setting: 'language', value: language });
    // The root layout also reacts to the setting; switching here first lets the
    // notification action titles / channel name be re-registered in the new language.
    applyLanguage(language);
    void registerNotificationCategory();
  }, []);
  const setDefaultAlertMode = useCallback((defaultAlertMode: AlertMode) => {
    const changed = getSettings().defaultAlertMode !== defaultAlertMode;
    updateSettings({ defaultAlertMode });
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

  const canCrash = stored.diagnosticsConsent === 'granted';
  const smokeTest = useMemo<SmokeTest | null>(
    () => (isDiagnosticsSmokeBuild() ? { sendTestError, canCrash, crash: crashForSmokeTest } : null),
    [canCrash],
  );

  return {
    settings,
    setTheme,
    setPalette,
    setLanguage,
    setDefaultAlertMode,
    setDefaultSnooze,
    diagnosticsEnabled: stored.diagnosticsConsent === 'granted',
    setDiagnosticsEnabled,
    alertModeOptions,
    notificationPermission,
    openSystemSettings,
    privacyPolicyUrl: PRIVACY_POLICY_URL,
    version: getAppVersion(),
    smokeTest,
  };
}
