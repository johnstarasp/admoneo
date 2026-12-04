import * as AlarmKit from '@modules/alarm-kit';
import { Linking, Platform } from 'react-native';

import { openNotificationSettings } from '../system';
import { telemetry } from '../telemetry';

jest.mock('@modules/alarm-kit', () => ({
  openAppNotificationSettings: jest.fn(() => Promise.resolve(true)),
}));
jest.mock('../telemetry', () => ({ telemetry: { captureException: jest.fn() } }));

const K = jest.mocked(AlarmKit);
const flush = () => new Promise((r) => setImmediate(r));

describe('openNotificationSettings', () => {
  let openSettings: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it("on iOS opens the app's notification settings, not the Settings root", async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    openNotificationSettings();
    await flush();
    expect(K.openAppNotificationSettings).toHaveBeenCalledTimes(1);
    expect(openSettings).not.toHaveBeenCalled();
  });

  it('on iOS falls back to Linking.openSettings when native opened nothing or failed', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    K.openAppNotificationSettings.mockResolvedValueOnce(false);
    openNotificationSettings();
    await flush();
    expect(openSettings).toHaveBeenCalledTimes(1);
    const boom = new Error('no url');
    K.openAppNotificationSettings.mockRejectedValueOnce(boom);
    openNotificationSettings();
    await flush();
    expect(openSettings).toHaveBeenCalledTimes(2);
    expect(telemetry.captureException).toHaveBeenCalledWith(boom, { op: 'system.openNotificationSettings' });
  });

  it("on Android opens the app's details page with Linking.openSettings", async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    openNotificationSettings();
    await flush();
    expect(openSettings).toHaveBeenCalledTimes(1);
    expect(K.openAppNotificationSettings).not.toHaveBeenCalled();
  });
});
