import { openAppNotificationSettings } from '@modules/alarm-kit';
import { nativeApplicationVersion, nativeBuildVersion } from 'expo-application';
import { Linking, Platform } from 'react-native';

import { telemetry } from './telemetry';

/** "1.0.0 (12)"; falls back to "-" where the native values are unavailable (web/dev). */
export function getAppVersion(): string {
  return `${nativeApplicationVersion ?? '-'} (${nativeBuildVersion ?? '-'})`;
}

export function openSystemSettings(): void {
  Linking.openSettings().catch((e: unknown) => telemetry.captureException(e, { op: 'system.openSettings' }));
}

/**
 * The app's notification settings. iOS: this app's page under Settings → Notifications
 * (`Linking.openSettings` lands on the Settings root on iOS 26), falling back to openSettings.
 * Android: the app's details page (Linking.openSettings), which lists Notifications.
 */
export function openNotificationSettings(): void {
  if (Platform.OS !== 'ios') {
    openSystemSettings();
    return;
  }
  openAppNotificationSettings().then(
    (opened) => {
      if (!opened) openSystemSettings();
    },
    (e: unknown) => {
      telemetry.captureException(e, { op: 'system.openNotificationSettings' });
      openSystemSettings();
    },
  );
}

export function openUrl(url: string): void {
  Linking.openURL(url).catch((e: unknown) => telemetry.captureException(e, { op: 'system.openUrl' }));
}
