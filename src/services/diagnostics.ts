import { getAnalytics, setAnalyticsCollectionEnabled } from '@react-native-firebase/analytics';
import { getCrashlytics, setCrashlyticsCollectionEnabled } from '@react-native-firebase/crashlytics';

import type { DiagnosticsConsent } from '@/data/settings';

/**
 * Turns Crashlytics + Analytics collection on only for 'granted'; 'unknown' and 'denied' turn it off.
 * firebase.json keeps both off by default, and the native SDKs persist the last value across launches
 * (also for headless starts that never run this). Never rejects.
 */
export async function applyDiagnosticsConsent(consent: DiagnosticsConsent): Promise<void> {
  const enabled = consent === 'granted';
  await Promise.allSettled([
    Promise.resolve().then(() => setCrashlyticsCollectionEnabled(getCrashlytics(), enabled)),
    Promise.resolve().then(() => setAnalyticsCollectionEnabled(getAnalytics(), enabled)),
  ]);
}
