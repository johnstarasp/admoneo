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
  let native: NonNullable<ReturnType<typeof import('../src/AlarmKitModule').getAlarmKitModule>>;

  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    jest.isolateModules(() => {
      api = require('../src');
      native = require('../src/AlarmKitModule').getAlarmKitModule()!;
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

  it('never passes the Android-only sync options to iOS (its sync takes one argument)', async () => {
    await api.sync([alarm], { channelName: 'Alarms' });
    expect(native.sync).toHaveBeenCalledWith([alarm]);
  });

  it('passes occurrence ids to stop, skipping the native call for an empty list', async () => {
    await api.stop([alarm.occurrenceId, 'r2@1']);
    expect(native.stop).toHaveBeenCalledWith([alarm.occurrenceId, 'r2@1']);
    await api.stop([]);
    expect(native.stop).toHaveBeenCalledTimes(1);
  });

  it('returns scheduled ids and drained actions from native', async () => {
    const action: AlarmAction = { key: 'k1', occurrenceId: alarm.occurrenceId, action: 'snooze', at: 1 };
    jest.mocked(native.scheduledOccurrenceIds).mockResolvedValueOnce([alarm.occurrenceId]);
    jest.mocked(native.drainActions).mockResolvedValueOnce([action]);
    await expect(api.scheduledOccurrenceIds()).resolves.toEqual([alarm.occurrenceId]);
    await expect(api.drainActions()).resolves.toEqual([action]);
  });

  it('reads the widget’s Done taps (dropping malformed ones) and clears applied ones', () => {
    jest.mocked(native.pendingWidgetDone!).mockReturnValueOnce([{ occurrenceId: 'r1@1', at: 5 }, { at: 6 }, null]);
    expect(api.pendingWidgetDone()).toEqual([{ occurrenceId: 'r1@1', at: 5 }]);
    api.clearWidgetDone(['r1@1']);
    expect(native.clearWidgetDone).toHaveBeenCalledWith(['r1@1']);
    api.clearWidgetDone([]);
    expect(native.clearWidgetDone).toHaveBeenCalledTimes(1);
  });

  it('reads pending Siri requests oldest first, dropping malformed ones, and clears handled ones', () => {
    jest.mocked(native.pendingSiriRequests!).mockReturnValueOnce([
      { id: 'b', kind: 'newNote', at: 9 },
      { id: 'a', kind: 'addReminder', text: 'Call mom tomorrow at 6', at: 5 },
      { id: 'c', kind: 'addReminder', text: 7, at: 6 },
      { kind: 'openNotes', at: 1 },
      { id: 'd', kind: 'dance', at: 2 },
      null,
    ]);
    expect(api.pendingSiriRequests()).toEqual([
      { id: 'a', kind: 'addReminder', text: 'Call mom tomorrow at 6', at: 5 },
      { id: 'c', kind: 'addReminder', at: 6 },
      { id: 'b', kind: 'newNote', at: 9 },
    ]);
    api.clearSiriRequests(['a']);
    expect(native.clearSiriRequests).toHaveBeenCalledWith(['a']);
    api.clearSiriRequests([]);
    expect(native.clearSiriRequests).toHaveBeenCalledTimes(1);
  });

  it('has no Siri requests on Android', () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    expect(api.pendingSiriRequests()).toEqual([]);
    expect(native.pendingSiriRequests).not.toHaveBeenCalled();
  });

  it('has no widget Done taps on Android', () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    expect(api.pendingWidgetDone()).toEqual([]);
    expect(native.pendingWidgetDone).not.toHaveBeenCalled();
  });

  it('maps the native drain payload to AlarmAction, dropping malformed entries', async () => {
    const stop = { key: `${alarm.occurrenceId}:stop:7`, occurrenceId: alarm.occurrenceId, action: 'stop', at: 7 };
    jest.mocked(native.drainActions).mockResolvedValueOnce([stop, { key: 'x', action: 'stop' }, null]);
    await expect(api.drainActions()).resolves.toEqual([stop]);
  });

  it('maps currentAlerting to { occurrenceId, reminderId, fireAt } or null', async () => {
    const ringing = { occurrenceId: alarm.occurrenceId, reminderId: 'r1', fireAt: alarm.fireAt };
    jest.mocked(native.currentAlerting).mockResolvedValueOnce({ ...ringing, title: 'Pills' });
    await expect(api.currentAlerting()).resolves.toEqual(ringing);
    jest.mocked(native.currentAlerting).mockResolvedValueOnce(null);
    await expect(api.currentAlerting()).resolves.toBeNull();
    jest.mocked(native.currentAlerting).mockResolvedValueOnce({ occurrenceId: alarm.occurrenceId });
    await expect(api.currentAlerting()).resolves.toBeNull();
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

  it('drops malformed onAlarmAction payloads', () => {
    const cb = jest.fn();
    const sub = api.addActionListener(cb);
    native.emit('onAlarmAction', { occurrenceId: alarm.occurrenceId } as unknown as AlarmAction);
    expect(cb).not.toHaveBeenCalled();
    sub.remove();
  });
});

describe('alarm-kit on iOS without the native module (Expo Go / old dev client)', () => {
  let api: AlarmKitApi;

  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    jest.isolateModules(() => {
      jest.doMock('expo', () => ({
        ...jest.requireActual('expo'),
        requireOptionalNativeModule: jest.fn(() => null),
      }));
      api = require('../src');
    });
  });

  afterEach(() => {
    jest.dontMock('expo');
    jest.restoreAllMocks();
  });

  it('reports unsupported and no-ops instead of crashing', async () => {
    expect(api.isSupported()).toBe(false);
    expect(api.getAuthorization()).toBe('unsupported');
    await expect(api.requestAuthorization()).resolves.toBe('unsupported');
    await expect(api.sync([alarm])).resolves.toBeUndefined();
    await expect(api.stop([alarm.occurrenceId])).resolves.toBeUndefined();
    await expect(api.scheduledOccurrenceIds()).resolves.toEqual([]);
    await expect(api.drainActions()).resolves.toEqual([]);
    await expect(api.currentAlerting()).resolves.toBeNull();
    api.addActionListener(jest.fn()).remove();
  });

  it('treats a throwing lookup the same as a missing module', () => {
    jest.isolateModules(() => {
      jest.doMock('expo', () => ({
        ...jest.requireActual('expo'),
        requireOptionalNativeModule: jest.fn(() => {
          throw new Error('boom');
        }),
      }));
      api = require('../src');
    });
    expect(api.isSupported()).toBe(false);
    expect(api.getAuthorization()).toBe('unsupported');
  });
});

describe('toAlarmAction (native drain payload → AlarmAction)', () => {
  const { toAlarmAction } = jest.requireActual<AlarmKitApi>('../src');
  const valid = { key: 'r1@1:snooze:5', occurrenceId: 'r1@1', action: 'snooze', at: 5 };

  it('keeps exactly the AlarmAction keys', () => {
    expect(toAlarmAction({ ...valid, extra: 'x' })).toEqual(valid);
    expect(toAlarmAction({ ...valid, action: 'stop' })).toEqual({ ...valid, action: 'stop' });
    expect(toAlarmAction({ ...valid, action: 'done' })).toEqual({ ...valid, action: 'done' });
  });

  it.each([
    ['null', null],
    ['a string', 'r1@1:snooze:5'],
    ['missing key', { ...valid, key: undefined }],
    ['empty key', { ...valid, key: '' }],
    ['empty occurrenceId', { ...valid, occurrenceId: '' }],
    ['unknown action', { ...valid, action: 'dismiss' }],
    ['string at', { ...valid, at: '5' }],
    ['NaN at', { ...valid, at: Number.NaN }],
  ])('rejects %s', (_label, raw) => {
    expect(toAlarmAction(raw)).toBeNull();
  });
});

describe('openAlarmSettings on iOS', () => {
  it('is Android only: never calls native and returns false', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    let api!: AlarmKitApi;
    let native!: NonNullable<ReturnType<typeof import('../src/AlarmKitModule').getAlarmKitModule>>;
    jest.isolateModules(() => {
      api = require('../src');
      native = require('../src/AlarmKitModule').getAlarmKitModule()!;
    });
    await expect(api.openAlarmSettings()).resolves.toBe(false);
    expect(native.openAlarmSettings).not.toHaveBeenCalled();
    jest.restoreAllMocks();
  });
});

describe('openAppNotificationSettings', () => {
  afterEach(() => jest.restoreAllMocks());

  const load = (os: 'ios' | 'android') => {
    jest.replaceProperty(Platform, 'OS', os);
    let api!: AlarmKitApi;
    let native!: NonNullable<ReturnType<typeof import('../src/AlarmKitModule').getAlarmKitModule>>;
    jest.isolateModules(() => {
      api = require('../src');
      native = require('../src/AlarmKitModule').getAlarmKitModule()!;
    });
    return { api, native };
  };

  it("on iOS opens the app's notification settings natively and returns whether it opened", async () => {
    const { api, native } = load('ios');
    await expect(api.openAppNotificationSettings()).resolves.toBe(true);
    expect(native.openAppNotificationSettings).toHaveBeenCalledTimes(1);
    jest.mocked(native.openAppNotificationSettings!).mockResolvedValueOnce(false);
    await expect(api.openAppNotificationSettings()).resolves.toBe(false);
  });

  it('on iOS returns false when the binary predates the function', async () => {
    const { api, native } = load('ios');
    const mod = native as { openAppNotificationSettings?: () => Promise<boolean> };
    const original = mod.openAppNotificationSettings;
    mod.openAppNotificationSettings = undefined;
    try {
      await expect(api.openAppNotificationSettings()).resolves.toBe(false);
    } finally {
      mod.openAppNotificationSettings = original;
    }
  });

  it('is iOS only: never calls native on Android and returns false', async () => {
    const { api, native } = load('android');
    await expect(api.openAppNotificationSettings()).resolves.toBe(false);
    expect(native.openAppNotificationSettings).not.toHaveBeenCalled();
  });
});

describe('alarm-kit on android (native mock)', () => {
  let api: AlarmKitApi;
  let native: NonNullable<ReturnType<typeof import('../src/AlarmKitModule').getAlarmKitModule>>;

  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'android');
    jest.isolateModules(() => {
      api = require('../src');
      native = require('../src/AlarmKitModule').getAlarmKitModule()!;
    });
  });

  afterEach(() => jest.restoreAllMocks());

  it('uses the native module for support, authorization and scheduling', async () => {
    expect(api.isSupported()).toBe(true);
    expect(api.getAuthorization()).toBe('notDetermined');
    await expect(api.requestAuthorization()).resolves.toBe('authorized');
    const full: NativeAlarm = {
      ...alarm,
      note: 'With water',
      snoozeCount: 2,
      colors: { background: '#F5F5FF', onBackground: '#0F0E17', tint: '#9572CC', onTint: '#FFFFFF' },
      colorsDark: { background: '#0F0E17', onBackground: '#FFFFFF', tint: '#B4AEF5', onTint: '#1C1C1E' },
      labels: {
        ...alarm.labels,
        reminder: 'Reminder',
        done: 'Done',
        snoozeFor: 'Snooze %d min',
        snoozedCount: 'snoozed %d×',
      },
    };
    await api.sync([full]);
    expect(native.sync).toHaveBeenCalledWith([full]);
    await api.stop([alarm.occurrenceId]);
    expect(native.stop).toHaveBeenCalledWith([alarm.occurrenceId]);
  });

  it('passes the alarm channel strings to sync only when given', async () => {
    const options = { channelName: 'Alarms', channelDescription: 'Ringing reminders' };
    await api.sync([alarm], options);
    expect(native.sync).toHaveBeenLastCalledWith([alarm], options);
    await api.sync([alarm]);
    expect(native.sync).toHaveBeenLastCalledWith([alarm]);
  });

  it('openAlarmSettings opens the most relevant system screen natively', async () => {
    await expect(api.openAlarmSettings()).resolves.toBe(true);
    expect(native.openAlarmSettings).toHaveBeenCalledTimes(1);
  });

  it('drains and emits the Android-only done action', async () => {
    const done: AlarmAction = { key: `${alarm.occurrenceId}:done:9`, occurrenceId: alarm.occurrenceId, action: 'done', at: 9 };
    jest.mocked(native.drainActions).mockResolvedValueOnce([done]);
    await expect(api.drainActions()).resolves.toEqual([done]);
    const cb = jest.fn();
    const sub = api.addActionListener(cb);
    native.emit('onAlarmAction', done);
    expect(cb).toHaveBeenCalledWith(done);
    sub.remove();
  });
});

describe('alarm-kit on android without the native module (Expo Go / build before Plan 2b)', () => {
  let api: AlarmKitApi;

  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'android');
    jest.isolateModules(() => {
      jest.doMock('expo', () => ({
        ...jest.requireActual('expo'),
        requireOptionalNativeModule: jest.fn(() => null),
      }));
      api = require('../src');
    });
  });

  afterEach(() => {
    jest.dontMock('expo');
    jest.restoreAllMocks();
  });

  it('reports unsupported and no-ops instead of crashing', async () => {
    expect(api.isSupported()).toBe(false);
    expect(api.getAuthorization()).toBe('unsupported');
    await expect(api.requestAuthorization()).resolves.toBe('unsupported');
    await expect(api.sync([alarm])).resolves.toBeUndefined();
    await expect(api.stop([alarm.occurrenceId])).resolves.toBeUndefined();
    await expect(api.scheduledOccurrenceIds()).resolves.toEqual([]);
    await expect(api.drainActions()).resolves.toEqual([]);
    await expect(api.openAlarmSettings()).resolves.toBe(false);
    await expect(api.openAppNotificationSettings()).resolves.toBe(false);
    api.addActionListener(jest.fn()).remove();
  });
});

describe('alarm-kit on web', () => {
  let api: AlarmKitApi;
  const getAlarmKitModule = jest.fn(() => {
    throw new Error('native module must not be loaded');
  });

  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'web');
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
    await expect(api.stop([alarm.occurrenceId])).resolves.toBeUndefined();
    await expect(api.scheduledOccurrenceIds()).resolves.toEqual([]);
    await expect(api.drainActions()).resolves.toEqual([]);
    await expect(api.currentAlerting()).resolves.toBeNull();
    api.addActionListener(jest.fn()).remove();
    expect(getAlarmKitModule).not.toHaveBeenCalled();
  });
});
