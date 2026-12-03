import { getCrashlytics } from '@react-native-firebase/crashlytics';

import { redactError, telemetry } from './telemetry';

type ErrorHandler = (error: unknown, isFatal?: boolean) => void;
type ErrorUtilsLike = {
  getGlobalHandler(): ErrorHandler;
  setGlobalHandler(handler: ErrorHandler): void;
};

/** The (internal, optional) Hermes hook React Native itself uses for unhandled rejection warnings in dev. */
export type HermesRejectionTracker = {
  enablePromiseRejectionTracker?: (options: {
    allRejections: boolean;
    onUnhandled: (id: number, error: unknown) => void;
    onHandled?: (id: number) => void;
  }) => void;
};

type Deps = { errorUtils?: ErrorUtilsLike; hermes?: HermesRejectionTracker; isDev?: boolean };

function redactedForNative(error: unknown): Error {
  try {
    return redactError(error);
  } catch {
    return new Error('[redacted]'); // e.g. a throwing getter on a hostile error object
  }
}

function hermesRuntime(): HermesRejectionTracker | undefined {
  return (globalThis as { HermesInternal?: HermesRejectionTracker }).HermesInternal;
}

/**
 * Uncaught JS errors and unhandled rejections go through `telemetry` (consent-gated, message redacted).
 * RNFB Crashlytics installs its own global handler, which reports raw error messages, when its instance
 * is first created. So we capture the handler that existed before it, create the instance, then replace
 * RNFB's handler with ours, chaining to that previous handler (RN's red box / native crash unchanged).
 * In release the chained error is redacted too: RN turns it into the native fatal (RCTFatal /
 * JavascriptException), whose text Crashlytics' native crash report would otherwise carry.
 * Known limitation: RNFB's own `promise`-library rejection tracker (crashlytics/lib/handlers.ts) can still
 * record raw messages for promises created by the `promise` npm package (rare under Hermes).
 * firebase.json additionally disables RNFB's JS error generation. Call once, from the app entry.
 */
export function installGlobalErrorHandlers({
  errorUtils = (globalThis as { ErrorUtils?: ErrorUtilsLike }).ErrorUtils,
  hermes = hermesRuntime(),
  isDev = __DEV__,
}: Deps = {}): void {
  if (!errorUtils) return; // non-RN target (web/node): no global handler to wrap
  const previous = errorUtils.getGlobalHandler();
  try {
    getCrashlytics(); // installs RNFB's handlers now, so they are replaced below rather than wrapping ours
  } catch {
    // Native module unavailable: nothing to replace, our handler still chains.
  }
  // Must always reach `previous`, or a fatal error would no longer crash / red-box the app.
  errorUtils.setGlobalHandler((error, isFatal) => {
    try {
      telemetry.captureException(error, { op: isFatal ? 'js.fatal' : 'js.error' });
    } catch {
      // Reporting is best-effort.
    }
    previous(isDev ? error : redactedForNative(error), isFatal); // dev keeps the readable red box
  });

  // In dev React Native registers this tracker for LogBox warnings; keep that. In release nothing does.
  if (!isDev) {
    hermes?.enablePromiseRejectionTracker?.({
      allRejections: true,
      onUnhandled: (_id, error) => telemetry.captureException(error, { op: 'js.unhandledRejection' }),
    });
  }
}
