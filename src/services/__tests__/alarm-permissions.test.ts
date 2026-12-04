import * as AlarmKit from '@modules/alarm-kit';
import { Platform } from 'react-native';

import { loggedEvents } from '@test/support/analytics-guard';

import {
  ensureAlarmPermission,
  getAlarmAuthorization,
  getAlarmAvailability,
  isAlarmKitSupported,
  openAlarmSettings,
} from '../alarm-permissions';
import { openNotificationSettings, openSystemSettings } from '../system';
import { telemetry } from '../telemetry';

jest.mock('@modules/alarm-kit', () => ({
  isSupported: jest.fn(() => true),
  getAuthorization: jest.fn(),
  requestAuthorization: jest.fn(() => Promise.resolve('authorized')),
  openAlarmSettings: jest.fn(() => Promise.resolve(true)),
}));
jest.mock('../system', () => ({ openSystemSettings: jest.fn(), openNotificationSettings: jest.fn() }));
jest.mock('../telemetry', () => ({ telemetry: { captureException: jest.fn() } }));

const K = jest.mocked(AlarmKit);

beforeEach(() => {
  jest.clearAllMocks();
  K.isSupported.mockReturnValue(true);
});

describe('ensureAlarmPermission', () => {
  it('asks the system only when not determined yet', async () => {
    K.getAuthorization.mockReturnValue('notDetermined');
    K.requestAuthorization.mockResolvedValueOnce('denied');
    expect(await ensureAlarmPermission()).toBe('denied');
    expect(K.requestAuthorization).toHaveBeenCalledTimes(1);
  });

  it.each(['authorized', 'denied', 'unsupported'] as const)('returns %s without prompting', async (state) => {
    K.getAuthorization.mockReturnValue(state);
    expect(await ensureAlarmPermission()).toBe(state);
    expect(K.requestAuthorization).not.toHaveBeenCalled();
    expect(loggedEvents()).toEqual([]);
  });

  it('getAlarmAuthorization reads the current state', () => {
    K.getAuthorization.mockReturnValue('authorized');
    expect(getAlarmAuthorization()).toBe('authorized');
  });

  it.each(['authorized', 'denied'] as const)('logs alarm_permission %s when the user was asked', async (answer) => {
    K.getAuthorization.mockReturnValue('notDetermined');
    K.requestAuthorization.mockResolvedValueOnce(answer);
    await ensureAlarmPermission();
    expect(loggedEvents()).toEqual([['alarm_permission', { result: answer }]]);
  });
});

describe('alarm availability', () => {
  it('isAlarmKitSupported reflects AlarmKit itself, not the permission', () => {
    K.getAuthorization.mockReturnValue('denied');
    expect(isAlarmKitSupported()).toBe(true);
    K.isSupported.mockReturnValue(false);
    expect(isAlarmKitSupported()).toBe(false);
  });

  it.each(['notDetermined', 'authorized', 'denied'] as const)('is %s when supported', (state) => {
    K.getAuthorization.mockReturnValue(state);
    expect(getAlarmAvailability()).toBe(state);
  });

  it('is unsupported when AlarmKit is missing, whatever the authorization says', () => {
    K.isSupported.mockReturnValue(false);
    K.getAuthorization.mockReturnValue('notDetermined');
    expect(getAlarmAvailability()).toBe('unsupported');
  });
});

describe('openAlarmSettings', () => {
  const flush = () => new Promise((r) => setImmediate(r));
  afterEach(() => jest.restoreAllMocks());

  it("on iOS opens the app's own page (its notification settings), not the Settings root", async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    openAlarmSettings();
    await flush();
    expect(openNotificationSettings).toHaveBeenCalledTimes(1);
    expect(openSystemSettings).not.toHaveBeenCalled();
    expect(K.openAlarmSettings).not.toHaveBeenCalled();
  });

  it('on Android opens the most relevant alarm screen natively', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    openAlarmSettings();
    await flush();
    expect(K.openAlarmSettings).toHaveBeenCalledTimes(1);
    expect(openSystemSettings).not.toHaveBeenCalled();
  });

  it('on Android falls back to the app settings when native cannot open one, or fails', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    K.openAlarmSettings.mockResolvedValueOnce(false);
    openAlarmSettings();
    await flush();
    expect(openSystemSettings).toHaveBeenCalledTimes(1);
    const boom = new Error('no activity');
    K.openAlarmSettings.mockRejectedValueOnce(boom);
    openAlarmSettings();
    await flush();
    expect(openSystemSettings).toHaveBeenCalledTimes(2);
    expect(telemetry.captureException).toHaveBeenCalledWith(boom, { op: 'alarm.openSettings' });
  });
});
