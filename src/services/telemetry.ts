import * as Sentry from '@sentry/react-native';

type Breadcrumb = Sentry.Breadcrumb;
type ErrorEvent = Sentry.ErrorEvent;

const REDACTED = '[redacted]';

/** SDK-set contexts that describe the device/app only; anything else could carry user content. */
const SAFE_CONTEXTS = new Set(['app', 'device', 'os', 'runtime', 'culture', 'trace']);

/** Breadcrumbs must never carry reminder titles: drop console output, strip UI/touch labels. */
export function scrubBreadcrumb(b: Breadcrumb): Breadcrumb | null {
  if (b.category === 'console') return null;
  if (b.category === 'touch' || b.category?.startsWith('ui.')) {
    const { message: _message, data: _data, ...rest } = b; // data.path labels can echo accessibilityLabel (titles)
    return rest;
  }
  if (b.category === 'navigation') {
    const { data: _data, ...rest } = b; // route params may carry ids/titles
    return rest;
  }
  return b;
}

/** Last line of defence: no request data, no free-form extras, only allow-listed contexts. */
export function scrubEvent<T extends ErrorEvent>(event: T): T {
  const { request: _request, extra: _extra, contexts, exception, logentry, ...rest } = event;
  const safe = contexts
    ? Object.fromEntries(Object.entries(contexts).filter(([key]) => SAFE_CONTEXTS.has(key)))
    : undefined;
  const out: ErrorEvent = { ...rest, contexts: safe };
  if (rest.message !== undefined) out.message = REDACTED; // error text may embed reminder content
  if (exception) {
    out.exception = {
      ...exception,
      values: exception.values?.map((v) => ({ ...v, value: REDACTED })), // keeps type, mechanism, stacktrace
    };
  }
  if (logentry) {
    const { message: _m, params: _p, ...restLog } = logentry;
    out.logentry = restLog;
  }
  return out as T;
}

let enabled = false;

/** Starts crash reporting. Without a DSN (local/dev/CI) this does nothing and the app still works. */
export function initTelemetry(
  dsn: string | undefined = process.env.EXPO_PUBLIC_SENTRY_DSN, // literal access so Expo inlines it at build time
): void {
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: process.env.EXPO_PUBLIC_APP_ENV ?? (__DEV__ ? 'development' : 'production'),
    sendDefaultPii: false,
    beforeBreadcrumb: scrubBreadcrumb,
    beforeSend: scrubEvent,
  });
  enabled = true;
}

export const telemetry = {
  /** `context` values are sent as tags; they must never include user content. */
  captureException(e: unknown, context?: Record<string, string>): void {
    if (!enabled) return;
    Sentry.captureException(e, context ? { tags: context } : undefined);
  },
};
