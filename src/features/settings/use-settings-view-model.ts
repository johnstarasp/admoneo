import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { PRIVACY_POLICY_URL } from '@/config';
import { updateSettings, useSettings, type Settings } from '@/data/settings';
import type { AlertMode, SnoozeMinutes } from '@/domain/types';
import { setLanguage as applyLanguage, type LanguagePreference } from '@/i18n';
import { analytics } from '@/services/analytics';
import { useServices } from '@/services/app-services';
import { getNotificationPermission, type NotificationPermission } from '@/services/notification-permissions';
import { registerNotificationCategory } from '@/services/notification-scheduler';
import { getAppVersion, openSystemSettings } from '@/services/system';
import type { ThemePreference } from '@/theme';

const ALL_ALERT_MODES: AlertMode[] = ['alarm', 'notification', 'both'];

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
  alertModeOptions: AlertMode[];
  notificationPermission: NotificationPermission;
  openSystemSettings: () => void;
  privacyPolicyUrl: string;
  version: string;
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

  const setTheme = useCallback((theme: ThemePreference) => {
    updateSettings({ theme });
    analytics.event('setting_changed', { setting: 'theme', value: theme });
  }, []);
  const setLanguage = useCallback((language: LanguagePreference) => {
    updateSettings({ language });
    analytics.event('setting_changed', { setting: 'language', value: language });
    // The root layout also reacts to the setting; switching here first lets the
    // notification action titles / channel name be re-registered in the new language.
    applyLanguage(language);
    void registerNotificationCategory();
  }, []);
  const setDefaultAlertMode = useCallback((defaultAlertMode: AlertMode) => {
    updateSettings({ defaultAlertMode });
    analytics.event('setting_changed', { setting: 'default_alert_mode', value: defaultAlertMode });
  }, []);
  const setDefaultSnooze = useCallback((defaultSnoozeMinutes: SnoozeMinutes) => {
    updateSettings({ defaultSnoozeMinutes });
    analytics.event('setting_changed', { setting: 'default_snooze', value: defaultSnoozeMinutes });
  }, []);
  const setDiagnosticsEnabled = useCallback((enabled: boolean) => {
    const value = enabled ? 'granted' : 'denied';
    // The root layout applies the new consent to Crashlytics + Analytics collection.
    updateSettings({ diagnosticsConsent: value });
    analytics.event('setting_changed', { setting: 'diagnostics', value }); // sent only when granted
  }, []);

  return {
    settings,
    setTheme,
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
  };
}
