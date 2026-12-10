import { getAnalytics, setAnalyticsCollectionEnabled } from '@react-native-firebase/analytics';
import {
  crash,
  deleteUnsentReports,
  getCrashlytics,
  setCrashlyticsCollectionEnabled,
} from '@react-native-firebase/crashlytics';

import { getSettings, type DiagnosticsConsent } from '@/data/settings';

import { analytics, type ScreenName } from './analytics';
import { isRealDevice } from './real-device';

/** The stored consent right now; a failed settings read counts as no consent. */
function stillGranted(): boolean {
  try {
    return getSettings().diagnosticsConsent === 'granted';
  } catch {
    return false; // kv-store read boundary
  }
}

/** Crashlytics: reports cached while collection was off were made without consent and never upload. */
async function applyCrashlytics(enabled: boolean, dropCached: boolean): Promise<void> {
  const crashlytics = getCrashlytics();
  if (enabled) {
    if (dropCached) await deleteUnsentReports(crashlytics); // a failure here keeps collection off
    if (!stillGranted()) return; // withdrawn meanwhile: the queued 'denied' apply follows
    await setCrashlyticsCollectionEnabled(crashlytics, true);
  } else {
    await setCrashlyticsCollectionEnabled(crashlytics, false);
    if (dropCached) await deleteUnsentReports(crashlytics);
  }
}

/**
 * Turns Crashlytics + Analytics collection on only for 'granted' on a physical phone; 'unknown', 'denied' and
 * simulators or emulators turn it off.
 * `previous` is the consent this was last applied with in this session (null on cold start); it is used to
 * drop cached Crashlytics reports on 'denied' and on any switch to 'granted' from a non-granted state.
 * firebase.json keeps both off by default, and the native SDKs persist the last value across launches
 * (also for headless starts that never run this). Call it from one place (the root layout). Never rejects.
 */
export function applyDiagnosticsConsent(
  consent: DiagnosticsConsent,
  previous: DiagnosticsConsent | null = null,
): Promise<void> {
  return enqueue(() => applyNow(consent, previous));
}

/**
 * Every apply runs after the previous one finished, so a quick on → off never lets a slow grant
 * (waiting on deleteUnsentReports) enable collection after the denial was applied. Enabling also
 * re-reads the stored consent, so a grant withdrawn meanwhile enables nothing.
 */
let queue: Promise<void> = Promise.resolve();
function enqueue(step: () => Promise<void>): Promise<void> {
  const run = queue.then(step).catch(() => undefined); // steps never reject; keep the queue alive anyway
  queue = run;
  return run;
}

async function applyNow(consent: DiagnosticsConsent, previous: DiagnosticsConsent | null): Promise<void> {
  // Simulators and emulators never collect, whatever the consent: test runs would count as users and crashes.
  const enabled = consent === 'granted' && isRealDevice();
  const dropCached = consent === 'denied' || (enabled && previous !== null && previous !== 'granted');
  await Promise.allSettled([
    Promise.resolve().then(() => applyCrashlytics(enabled, dropCached)),
    Promise.resolve().then(() =>
      setAnalyticsCollectionEnabled(getAnalytics(), enabled && stillGranted()),
    ),
  ]);
}

/**
 * The root layout's consent path: applies the consent, and on a grant (a switch to 'granted' within this
 * session, not a cold start) logs the grant and the screen the user is on only once collection is on, so
 * neither is dropped and the first visit after "Yes" is counted. Never rejects.
 */
export function applyConsentAndTrack(
  consent: DiagnosticsConsent,
  previous: DiagnosticsConsent | null,
  currentScreen: () => ScreenName | null,
): Promise<void> {
  return enqueue(async () => {
    await applyNow(consent, previous);
    if (consent !== 'granted' || previous === null || previous === 'granted' || !stillGranted()) return;
    analytics.event('setting_changed', { setting: 'diagnostics', value: 'granted' });
    const screen = currentScreen();
    if (screen !== null) analytics.screen(screen);
  });
}

/** Owner smoke test (EXPO_PUBLIC_DIAGNOSTICS_SMOKE builds only): a native crash, only with consent. */
export function crashForSmokeTest(): void {
  if (stillGranted()) crash(getCrashlytics());
}
