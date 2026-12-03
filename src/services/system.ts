import { nativeApplicationVersion, nativeBuildVersion } from 'expo-application';
import { Linking } from 'react-native';

import { telemetry } from './telemetry';

/** "1.0.0 (12)"; falls back to "-" where the native values are unavailable (web/dev). */
export function getAppVersion(): string {
  return `${nativeApplicationVersion ?? '-'} (${nativeBuildVersion ?? '-'})`;
}

export function openSystemSettings(): void {
  Linking.openSettings().catch((e: unknown) => telemetry.captureException(e, { op: 'system.openSettings' }));
}

export function openUrl(url: string): void {
  Linking.openURL(url).catch((e: unknown) => telemetry.captureException(e, { op: 'system.openUrl' }));
}
