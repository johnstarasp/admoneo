import { getAnalytics, setAnalyticsCollectionEnabled } from '@react-native-firebase/analytics';
import {
  deleteUnsentReports,
  getCrashlytics,
  setCrashlyticsCollectionEnabled,
} from '@react-native-firebase/crashlytics';

import type { DiagnosticsConsent } from '@/data/settings';

/** Crashlytics: reports cached while collection was off were made without consent and never upload. */
async function applyCrashlytics(enabled: boolean, dropCached: boolean): Promise<void> {
  const crashlytics = getCrashlytics();
  if (enabled) {
    if (dropCached) await deleteUnsentReports(crashlytics); // a failure here keeps collection off
    await setCrashlyticsCollectionEnabled(crashlytics, true);
  } else {
    await setCrashlyticsCollectionEnabled(crashlytics, false);
    if (dropCached) await deleteUnsentReports(crashlytics);
  }
}

/**
 * Turns Crashlytics + Analytics collection on only for 'granted'; 'unknown' and 'denied' turn it off.
 * `previous` is the consent this was last applied with in this session (null on cold start); it is used to
 * drop cached Crashlytics reports on 'denied' and on any switch to 'granted' from a non-granted state.
 * firebase.json keeps both off by default, and the native SDKs persist the last value across launches
 * (also for headless starts that never run this). Call it from one place (the root layout). Never rejects.
 */
export async function applyDiagnosticsConsent(
  consent: DiagnosticsConsent,
  previous: DiagnosticsConsent | null = null,
): Promise<void> {
  const enabled = consent === 'granted';
  const dropCached = consent === 'denied' || (enabled && previous !== null && previous !== 'granted');
  await Promise.allSettled([
    Promise.resolve().then(() => applyCrashlytics(enabled, dropCached)),
    Promise.resolve().then(() => setAnalyticsCollectionEnabled(getAnalytics(), enabled)),
  ]);
}
