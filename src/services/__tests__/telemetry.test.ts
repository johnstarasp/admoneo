import * as Sentry from '@sentry/react-native';

import { initTelemetry, scrubBreadcrumb, scrubEvent, telemetry } from '../telemetry';

beforeEach(() => jest.clearAllMocks());

describe('scrubBreadcrumb', () => {
  it('drops console breadcrumbs', () => {
    expect(scrubBreadcrumb({ category: 'console', message: 'x' })).toBeNull();
  });

  it('strips message from ui and touch breadcrumbs', () => {
    expect(scrubBreadcrumb({ category: 'ui.click', message: 'Pick up package' })?.message).toBeUndefined();
    expect(scrubBreadcrumb({ category: 'touch', message: 'Pick up package' })?.message).toBeUndefined();
  });

  it('keeps other breadcrumbs untouched', () => {
    const b = { category: 'navigation', message: 'go' };
    expect(scrubBreadcrumb(b)).toEqual(b);
  });
});

describe('scrubEvent', () => {
  it('drops request and unknown extra/contexts, keeping ours', () => {
    const out = scrubEvent({
      type: undefined,
      request: { data: 'title' },
      extra: { title: 'Pick up package', op: 'app.init' },
      contexts: { device: { model: 'x' }, custom: { note: 'secret' }, app: { app_version: '1' } },
    });
    expect(out.request).toBeUndefined();
    expect(out.extra).toBeUndefined();
    expect(out.contexts).toEqual({ device: { model: 'x' }, app: { app_version: '1' } });
  });
});

describe('initTelemetry', () => {
  it('does not init Sentry without a DSN', () => {
    initTelemetry('');
    expect(Sentry.init).not.toHaveBeenCalled();
    expect(() => telemetry.captureException(new Error('x'), { op: 'a' })).not.toThrow();
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });

  it('inits with scrubbing and no PII when a DSN is set, then forwards exceptions with tags', () => {
    initTelemetry('https://k@example.ingest.sentry.io/1');
    expect(Sentry.init).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: 'https://k@example.ingest.sentry.io/1',
        sendDefaultPii: false,
        beforeBreadcrumb: scrubBreadcrumb,
        beforeSend: scrubEvent,
      }),
    );
    const e = new Error('x');
    telemetry.captureException(e, { op: 'app.init' });
    expect(Sentry.captureException).toHaveBeenCalledWith(e, { tags: { op: 'app.init' } });
  });
});
