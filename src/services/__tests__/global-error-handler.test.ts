import { getCrashlytics, recordError, setAttribute } from '@react-native-firebase/crashlytics';
import Storage from 'expo-sqlite/kv-store';

import * as settings from '@/data/settings';
import { updateSettings } from '@/data/settings';

import { installGlobalErrorHandlers, type HermesRejectionTracker } from '../global-error-handler';

const TITLE = 'Pick up package';
type Handler = (error: unknown, isFatal?: boolean) => void;

function fakeErrorUtils(initial: Handler) {
  let current = initial;
  return {
    getGlobalHandler: jest.fn(() => current),
    setGlobalHandler: jest.fn((h: Handler) => {
      current = h;
    }),
    current: () => current,
  };
}

afterEach(() => jest.restoreAllMocks());

beforeEach(() => {
  jest.clearAllMocks();
  Storage.clear();
  updateSettings({});
});

describe('installGlobalErrorHandlers', () => {
  it('creates the Crashlytics instance first, so our handler replaces the one RNFB installs', () => {
    const errorUtils = fakeErrorUtils(jest.fn());
    installGlobalErrorHandlers({ errorUtils, isDev: true });
    const created = jest.mocked(getCrashlytics).mock.invocationCallOrder[0];
    expect(created).toBeLessThan(errorUtils.setGlobalHandler.mock.invocationCallOrder[0]);
    expect(errorUtils.getGlobalHandler.mock.invocationCallOrder[0]).toBeLessThan(created);
  });

  it('in dev, chains the original error to the previous handler (readable red box)', () => {
    const previous = jest.fn();
    const errorUtils = fakeErrorUtils(previous);
    installGlobalErrorHandlers({ errorUtils, isDev: true });
    const e = new Error(TITLE);
    errorUtils.current()(e, true);
    expect(previous).toHaveBeenCalledWith(e, true);
  });

  it('in release, chains a redacted error so the native fatal (and its crash report) carries no user text', () => {
    const previous = jest.fn();
    const errorUtils = fakeErrorUtils(previous);
    installGlobalErrorHandlers({ errorUtils, hermes: undefined, isDev: false });
    const e = new TypeError(`${TITLE}\n${TITLE}`);
    errorUtils.current()(e, true);

    expect(previous).toHaveBeenCalledTimes(1);
    const [chained, isFatal] = previous.mock.calls[0] as [Error, boolean];
    expect(isFatal).toBe(true);
    expect(chained).toBeInstanceOf(Error);
    expect(chained).not.toBe(e);
    expect(chained.name).toBe('TypeError');
    expect(chained.message).toBe('[redacted]');
    const frames = (s: string | undefined) => (s ?? '').split('\n').filter((l) => /^\s+at /.test(l));
    expect(frames(chained.stack)).toEqual(frames(e.stack));
    expect(frames(chained.stack).length).toBeGreaterThan(0);
    expect(chained.stack).not.toContain(TITLE);
  });

  it('in release, never chains a non-Error throwable as-is', () => {
    const previous = jest.fn();
    const errorUtils = fakeErrorUtils(previous);
    installGlobalErrorHandlers({ errorUtils, hermes: undefined, isDev: false });
    errorUtils.current()(TITLE, false);
    const [chained, isFatal] = previous.mock.calls[0] as [Error, boolean];
    expect(isFatal).toBe(false);
    expect(chained.message).toBe('[redacted]');
    expect(chained.stack).not.toContain(TITLE);
  });

  it('reports fatal and non-fatal errors redacted, with a static op, when consent is granted', () => {
    updateSettings({ diagnosticsConsent: 'granted' });
    const errorUtils = fakeErrorUtils(jest.fn());
    installGlobalErrorHandlers({ errorUtils, isDev: true });

    errorUtils.current()(new Error(TITLE), true);
    errorUtils.current()(new TypeError(TITLE), false);

    expect(jest.mocked(setAttribute).mock.calls.map((c) => c.slice(1))).toEqual([
      ['op', 'js.fatal'],
      ['op', 'js.error'],
    ]);
    const recorded = jest.mocked(recordError).mock.calls.map((c) => c[1]);
    expect(recorded.map((r) => [r.name, r.message])).toEqual([
      ['Error', '[redacted]'],
      ['TypeError', '[redacted]'],
    ]);
    expect(JSON.stringify(recorded.map((r) => r.stack))).not.toContain(TITLE);
  });

  it('reports nothing without consent but still chains', () => {
    const previous = jest.fn();
    const errorUtils = fakeErrorUtils(previous);
    installGlobalErrorHandlers({ errorUtils, isDev: true });
    errorUtils.current()(TITLE, true);
    expect(recordError).not.toHaveBeenCalled();
    expect(previous).toHaveBeenCalledWith(TITLE, true);
  });

  it('still chains when reporting fails', () => {
    updateSettings({ diagnosticsConsent: 'granted' });
    jest.mocked(recordError).mockImplementationOnce(() => {
      throw new Error('native unavailable');
    });
    const previous = jest.fn();
    const errorUtils = fakeErrorUtils(previous);
    installGlobalErrorHandlers({ errorUtils, isDev: true });
    errorUtils.current()(new Error('x'), false);
    expect(previous).toHaveBeenCalledTimes(1);
  });

  it('in release, tracks unhandled Hermes promise rejections and reports them redacted', () => {
    updateSettings({ diagnosticsConsent: 'granted' });
    const hermes: HermesRejectionTracker = { enablePromiseRejectionTracker: jest.fn() };
    installGlobalErrorHandlers({ errorUtils: fakeErrorUtils(jest.fn()), hermes, isDev: false });

    expect(hermes.enablePromiseRejectionTracker).toHaveBeenCalledWith(
      expect.objectContaining({ allRejections: true }),
    );
    const { onUnhandled } = jest.mocked(hermes.enablePromiseRejectionTracker!).mock.calls[0][0];
    onUnhandled(1, new Error(TITLE));
    expect(setAttribute).toHaveBeenCalledWith(expect.anything(), 'op', 'js.unhandledRejection');
    const recorded = jest.mocked(recordError).mock.calls[0][1];
    expect(recorded.message).toBe('[redacted]');
    expect(recorded.stack).not.toContain(TITLE);
  });

  it("in dev, leaves React Native's own rejection tracker (LogBox warnings) alone", () => {
    const hermes: HermesRejectionTracker = { enablePromiseRejectionTracker: jest.fn() };
    installGlobalErrorHandlers({ errorUtils: fakeErrorUtils(jest.fn()), hermes, isDev: true });
    expect(hermes.enablePromiseRejectionTracker).not.toHaveBeenCalled();
  });

  it('does not fail without Hermes (no rejection tracker available)', () => {
    expect(() =>
      installGlobalErrorHandlers({ errorUtils: fakeErrorUtils(jest.fn()), hermes: undefined, isDev: false }),
    ).not.toThrow();
  });

  it.each([true, false])('still chains when reading consent throws (isDev=%s)', (isDev) => {
    jest.spyOn(settings, 'getSettings').mockImplementation(() => {
      throw new Error('kv-store unavailable');
    });
    const previous = jest.fn();
    const errorUtils = fakeErrorUtils(previous);
    installGlobalErrorHandlers({ errorUtils, hermes: undefined, isDev });
    errorUtils.current()(new Error(TITLE), true);
    expect(previous).toHaveBeenCalledTimes(1);
  });

  it('in release, chains an Error with a non-string message, redacted', () => {
    updateSettings({ diagnosticsConsent: 'granted' });
    const previous = jest.fn();
    const errorUtils = fakeErrorUtils(previous);
    installGlobalErrorHandlers({ errorUtils, hermes: undefined, isDev: false });
    const e = new Error('x');
    Object.defineProperty(e, 'message', { value: { title: TITLE } });
    errorUtils.current()(e, true);
    const [chained] = previous.mock.calls[0] as [Error];
    expect(chained.message).toBe('[redacted]');
    expect(JSON.stringify({ m: chained.message, s: chained.stack })).not.toContain(TITLE);
  });

  it('in release, still chains a redacted Error when redaction itself throws', () => {
    const previous = jest.fn();
    const errorUtils = fakeErrorUtils(previous);
    installGlobalErrorHandlers({ errorUtils, hermes: undefined, isDev: false });
    const hostile = new Error(TITLE);
    Object.defineProperty(hostile, 'name', {
      get() {
        throw new Error('getter');
      },
    });
    errorUtils.current()(hostile, true);
    const [chained, isFatal] = previous.mock.calls[0] as [Error, boolean];
    expect(isFatal).toBe(true);
    expect(chained).toBeInstanceOf(Error);
    expect(chained.message).toBe('[redacted]');
  });

  it('is a no-op when there is no global ErrorUtils', () => {
    const g = globalThis as { ErrorUtils?: unknown };
    const saved = g.ErrorUtils;
    delete g.ErrorUtils;
    try {
      expect(() => installGlobalErrorHandlers({ isDev: true })).not.toThrow();
    } finally {
      g.ErrorUtils = saved;
    }
  });
});
