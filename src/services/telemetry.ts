import * as Sentry from '@sentry/react-native';

type Breadcrumb = Sentry.Breadcrumb;
type ErrorEvent = Sentry.ErrorEvent;

/** SDK-set contexts that describe the device/app only; anything else could carry user content. */
const SAFE_CONTEXTS = new Set(['app', 'device', 'os', 'runtime', 'culture', 'trace']);

/** Breadcrumbs must never carry reminder titles: drop console output, strip UI/touch labels. */
export function scrubBreadcrumb(b: Breadcrumb): Breadcrumb | null {
  if (b.category === 'console') return null;
  if (b.category === 'touch' || b.category?.startsWith('ui.')) {
    const { message: _message, ...rest } = b;
    return rest;
  }
  return b;
}

/** Last line of defence: no request data, no free-form extras, only allow-listed contexts. */
export function scrubEvent<T extends ErrorEvent>(event: T): T {
  const { request: _request, extra: _extra, contexts, ...rest } = event;
  const safe = contexts
    ? Object.fromEntries(Object.entries(contexts).filter(([key]) => SAFE_CONTEXTS.has(key)))
    : undefined;
  return { ...rest, contexts: safe } as T;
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
