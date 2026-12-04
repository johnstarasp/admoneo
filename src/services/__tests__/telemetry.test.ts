import { getCrashlytics, recordError, setAttribute } from '@react-native-firebase/crashlytics';
import Storage from 'expo-sqlite/kv-store';

import * as settings from '@/data/settings';
import { updateSettings } from '@/data/settings';

import { redactError, telemetry } from '../telemetry';

const TITLE = 'Pick up package';

afterEach(() => jest.restoreAllMocks());

beforeEach(() => {
  jest.clearAllMocks();
  Storage.clear();
  updateSettings({});
});

describe('redactError', () => {
  it('keeps the name and stack frames but drops the message', () => {
    const e = new TypeError(`${TITLE} failed`);
    const out = redactError(e);
    expect(out).toBeInstanceOf(Error);
    expect(out.name).toBe('TypeError');
    expect(out.message).toBe('[redacted]');
    const frames = (s: string | undefined) => (s ?? '').split('\n').filter((l) => /^\s+at /.test(l));
    expect(frames(out.stack)).toEqual(frames(e.stack));
    expect(frames(out.stack).length).toBeGreaterThan(0);
  });

  it('removes the message from the stack header too, including multi-line messages', () => {
    const e = new Error(`${TITLE}\nsecond line ${TITLE}`);
    const out = redactError(e);
    expect(out.stack).not.toContain(TITLE);
    expect(out.stack?.split('\n')[0]).toBe('Error: [redacted]');
  });

  it('keeps a custom error name', () => {
    const e = new Error(TITLE);
    e.name = 'MigrationError';
    expect(redactError(e).name).toBe('MigrationError');
    expect(redactError(e).stack).not.toContain(TITLE);
  });

  it('keeps frames when the message is short enough to appear inside them', () => {
    for (const msg of ['a', 'at', 'js', 'x\ny']) {
      const e = new Error(msg);
      const frames = (s: string | undefined) => (s ?? '').split('\n').filter((l) => /^\s+at /.test(l));
      expect(frames(redactError(e).stack)).toEqual(frames(e.stack));
    }
  });

  it('copes with a non-string message, name or stack', () => {
    const e = new Error('x');
    Object.defineProperty(e, 'message', { value: { title: TITLE } });
    const out = redactError(e);
    expect(out.message).toBe('[redacted]');
    expect(out.name).toBe('Error');
    expect(out.stack?.split('\n').some((l) => /^\s+at /.test(l))).toBe(true);

    const odd = new Error('x');
    Object.defineProperty(odd, 'name', { value: 42 });
    Object.defineProperty(odd, 'stack', { value: 7 });
    expect(redactError(odd)).toMatchObject({ name: 'Error', message: '[redacted]' });
  });

  it('never leaks non-Error throwables', () => {
    for (const thrown of [TITLE, { title: TITLE }, 42, null, undefined]) {
      const out = redactError(thrown);
      expect(out.message).toBe('[redacted]');
      expect(JSON.stringify({ m: out.message, s: out.stack, n: out.name })).not.toContain(TITLE);
    }
  });
});

describe('telemetry.captureException', () => {
  it('is a no-op while consent is unknown (default) or denied', () => {
    telemetry.captureException(new Error(TITLE), { op: 'app.init' });
    updateSettings({ diagnosticsConsent: 'denied' });
    telemetry.captureException(new Error(TITLE), { op: 'app.init' });
    expect(getCrashlytics).not.toHaveBeenCalled();
    expect(recordError).not.toHaveBeenCalled();
    expect(setAttribute).not.toHaveBeenCalled();
  });

  it('records a redacted error and the op attribute when consent is granted', () => {
    updateSettings({ diagnosticsConsent: 'granted' });
    const e = new RangeError(`${TITLE} failed`);
    telemetry.captureException(e, { op: 'edit.create' });

    expect(setAttribute).toHaveBeenCalledTimes(1);
    expect(setAttribute).toHaveBeenCalledWith(expect.anything(), 'op', 'edit.create');
    expect(recordError).toHaveBeenCalledTimes(1);
    const recorded = jest.mocked(recordError).mock.calls[0][1];
    expect(recorded).toBeInstanceOf(Error);
    expect(recorded.name).toBe('RangeError');
    expect(recorded.message).toBe('[redacted]');
    expect(recorded.stack).not.toContain(TITLE);
  });

  it('drops context values other than op', () => {
    updateSettings({ diagnosticsConsent: 'granted' });
    telemetry.captureException(new Error('x'), { op: 'app.refresh', title: TITLE, id: 'r1' });
    expect(setAttribute).toHaveBeenCalledTimes(1);
    expect(setAttribute).toHaveBeenCalledWith(expect.anything(), 'op', 'app.refresh');
    expect(JSON.stringify(jest.mocked(setAttribute).mock.calls)).not.toContain(TITLE);
  });

  it('records without attributes when no context is given', () => {
    updateSettings({ diagnosticsConsent: 'granted' });
    telemetry.captureException(new Error('x'));
    expect(setAttribute).not.toHaveBeenCalled();
    expect(recordError).toHaveBeenCalledTimes(1);
  });

  it('never throws when reading the consent setting fails', () => {
    jest.spyOn(settings, 'getSettings').mockImplementation(() => {
      throw new Error('kv-store unavailable');
    });
    expect(() => telemetry.captureException(new Error('x'), { op: 'a' })).not.toThrow();
    expect(recordError).not.toHaveBeenCalled();
  });

  it('never throws, even if the native module does', () => {
    updateSettings({ diagnosticsConsent: 'granted' });
    jest.mocked(recordError).mockImplementationOnce(() => {
      throw new Error('native unavailable');
    });
    jest.mocked(setAttribute).mockImplementationOnce(() => Promise.reject(new Error('native unavailable')));
    expect(() => telemetry.captureException(new Error('x'), { op: 'a' })).not.toThrow();
  });
});

describe('telemetry.captureCount', () => {
  it('records the fixed text with the count, unredacted, and the op attribute when consent is granted', () => {
    updateSettings({ diagnosticsConsent: 'granted' });
    telemetry.captureCount('sync.docsRejected', 3, 'sync.push');
    expect(setAttribute).toHaveBeenCalledWith(expect.anything(), 'op', 'sync.push');
    expect(recordError).toHaveBeenCalledTimes(1);
    expect(jest.mocked(recordError).mock.calls[0][1].message).toBe('sync.push: 3 docs rejected by the security rules');
  });

  it('is a no-op without consent', () => {
    telemetry.captureCount('sync.malformedDocsSkipped', 2, 'sync.pull');
    expect(recordError).not.toHaveBeenCalled();
  });
});
