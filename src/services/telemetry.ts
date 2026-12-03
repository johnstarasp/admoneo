import { getCrashlytics, recordError, setAttribute } from '@react-native-firebase/crashlytics';

import { getSettings } from '@/data/settings';

const REDACTED = '[redacted]';

/** A stack line that is a frame: V8/Hermes `    at fn (file:1:2)` or JSC `fn@file:1:2`. */
const FRAME = /^\s+at |@\S*:\d+:\d+$/;

/** Message lines this short also occur inside ordinary frames (`at`, file names), so they are not filtered. */
const MIN_FILTERED_LENGTH = 4;

const text = (v: unknown): string => (typeof v === 'string' ? v : '');

/**
 * Error text can embed reminder titles/notes, so only the error's name and stack frames leave the
 * device. The stack header (`Name: message`, possibly multi-line) is rebuilt with the redacted text,
 * and any frame line that repeats a (non-trivial) line of the message is dropped. Tolerates errors
 * whose name/message/stack are not strings; a throwing getter still throws (callers guard).
 */
export function redactError(e: unknown): Error {
  const out = new Error(REDACTED);
  // A non-Error has no stack of its own and is never stringified; our stack still shows the call site.
  if (!(e instanceof Error)) return out;
  const name = text(e.name) || 'Error';
  out.name = name;
  const messageLines = text(e.message)
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length >= MIN_FILTERED_LENGTH);
  const frames = text(e.stack)
    .split('\n')
    .filter((line) => FRAME.test(line) && !messageLines.some((m) => line.includes(m)));
  out.stack = [`${name}: ${REDACTED}`, ...frames].join('\n');
  return out;
}

export const telemetry = {
  /**
   * Reports a handled error to Crashlytics, only with the user's consent. The message is redacted and
   * only the static `op` tag of `context` is sent; any other context key is dropped.
   */
  captureException(e: unknown, context?: Record<string, string>): void {
    try {
      if (getSettings().diagnosticsConsent !== 'granted') return; // sync kv-store read: inside the guard
      const crashlytics = getCrashlytics();
      const op = context?.op;
      if (op !== undefined) setAttribute(crashlytics, 'op', op).catch(() => undefined);
      recordError(crashlytics, redactError(e));
    } catch {
      // Reporting must never break the app (settings store or native module unavailable).
    }
  },
};
