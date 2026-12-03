import { getCrashlytics, recordError, setAttribute } from '@react-native-firebase/crashlytics';

import { getSettings } from '@/data/settings';

const REDACTED = '[redacted]';

/** A stack line that is a frame: V8/Hermes `    at fn (file:1:2)` or JSC `fn@file:1:2`. */
const FRAME = /^\s+at |@\S*:\d+:\d+$/;

/**
 * Error text can embed reminder titles/notes, so only the error's name and stack frames leave the
 * device. The stack header (`Name: message`, possibly multi-line) is rebuilt with the redacted text,
 * and any line that repeats part of the message is dropped.
 */
export function redactError(e: unknown): Error {
  const out = new Error(REDACTED);
  // A non-Error has no stack of its own and is never stringified; our stack still shows the call site.
  if (!(e instanceof Error)) return out;
  out.name = e.name;
  const messageLines = e.message
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const frames = (e.stack ?? '')
    .split('\n')
    .filter((line) => FRAME.test(line) && !messageLines.some((m) => line.includes(m)));
  out.stack = [`${e.name}: ${REDACTED}`, ...frames].join('\n');
  return out;
}

function consentGranted(): boolean {
  return getSettings().diagnosticsConsent === 'granted';
}

export const telemetry = {
  /**
   * Reports a handled error to Crashlytics, only with the user's consent. The message is redacted and
   * only the static `op` tag of `context` is sent; any other context key is dropped.
   */
  captureException(e: unknown, context?: Record<string, string>): void {
    if (!consentGranted()) return;
    try {
      const crashlytics = getCrashlytics();
      const op = context?.op;
      if (op !== undefined) setAttribute(crashlytics, 'op', op).catch(() => undefined);
      recordError(crashlytics, redactError(e));
    } catch {
      // Reporting must never break the app (e.g. native module missing in a misconfigured build).
    }
  },
};
