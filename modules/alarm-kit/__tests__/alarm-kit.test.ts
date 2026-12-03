import { Platform } from 'react-native';

import type { AlarmAction, NativeAlarm } from '../src/AlarmKit.types';

type AlarmKitApi = typeof import('../src');

const alarm: NativeAlarm = {
  occurrenceId: 'r1@1733990400000',
  reminderId: 'r1',
  fireAt: 1733990400000,
  title: 'Pills',
  mode: 'both',
  snoozeMinutes: 10,
  labels: { stop: 'Stop', snooze: 'Snooze', bothDone: 'Done', bothSnooze: 'Snooze' },
};

describe('alarm-kit on iOS (native mock)', () => {
  let api: AlarmKitApi;
  let native: ReturnType<typeof import('../src/AlarmKitModule').getAlarmKitModule>;

  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    jest.isolateModules(() => {
      api = require('../src');
      native = require('../src/AlarmKitModule').getAlarmKitModule();
    });
  });

  afterEach(() => jest.restoreAllMocks());

  it('delegates support and authorization to the native module', async () => {
    expect(api.isSupported()).toBe(true);
    expect(api.getAuthorization()).toBe('notDetermined');
    await expect(api.requestAuthorization()).resolves.toBe('authorized');
    expect(native.requestAuthorization).toHaveBeenCalledTimes(1);
  });

  it('passes alarms to sync unchanged', async () => {
    await api.sync([alarm]);
    expect(native.sync).toHaveBeenCalledWith([alarm]);
  });

  it('returns scheduled ids and drained actions from native', async () => {
    const action: AlarmAction = { key: 'k1', occurrenceId: alarm.occurrenceId, action: 'snooze', at: 1 };
    jest.mocked(native.scheduledOccurrenceIds).mockResolvedValueOnce([alarm.occurrenceId]);
    jest.mocked(native.drainActions).mockResolvedValueOnce([action]);
    await expect(api.scheduledOccurrenceIds()).resolves.toEqual([alarm.occurrenceId]);
    await expect(api.drainActions()).resolves.toEqual([action]);
  });

  it('delivers onAlarmAction events to listeners until removed', () => {
    const cb = jest.fn();
    const sub = api.addActionListener(cb);
    const action: AlarmAction = { key: 'k2', occurrenceId: alarm.occurrenceId, action: 'stop', at: 2 };
    native.emit('onAlarmAction', action);
    expect(cb).toHaveBeenCalledWith(action);
    sub.remove();
    native.emit('onAlarmAction', action);
    expect(cb).toHaveBeenCalledTimes(1);
  });
});

describe.each(['android', 'web'] as const)('alarm-kit on %s', (os) => {
  let api: AlarmKitApi;
  const getAlarmKitModule = jest.fn(() => {
    throw new Error('native module must not be loaded');
  });

  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', os);
    jest.isolateModules(() => {
      jest.doMock('../src/AlarmKitModule', () => ({ getAlarmKitModule }));
      api = require('../src');
    });
  });

  afterEach(() => jest.restoreAllMocks());

  it('reports unsupported and no-ops without touching the native module', async () => {
    expect(api.isSupported()).toBe(false);
    expect(api.getAuthorization()).toBe('unsupported');
    await expect(api.requestAuthorization()).resolves.toBe('unsupported');
    await expect(api.sync([alarm])).resolves.toBeUndefined();
    await expect(api.scheduledOccurrenceIds()).resolves.toEqual([]);
    await expect(api.drainActions()).resolves.toEqual([]);
    api.addActionListener(jest.fn()).remove();
    expect(getAlarmKitModule).not.toHaveBeenCalled();
  });
});
