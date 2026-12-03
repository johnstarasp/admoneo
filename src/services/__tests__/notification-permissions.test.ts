import * as Notifications from 'expo-notifications';

import { ensureNotificationPermission, getNotificationPermission } from '../notification-permissions';

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
}));
const N = jest.mocked(Notifications);
const perm = (status: string) => ({ status }) as unknown as Notifications.NotificationPermissionsStatus;

beforeEach(() => jest.clearAllMocks());

describe('notification permissions', () => {
  it('maps the current status', async () => {
    N.getPermissionsAsync.mockResolvedValue(perm('undetermined'));
    expect(await getNotificationPermission()).toBe('undetermined');
    N.getPermissionsAsync.mockResolvedValue(perm('granted'));
    expect(await getNotificationPermission()).toBe('granted');
  });

  it('requests only when undetermined', async () => {
    N.getPermissionsAsync.mockResolvedValue(perm('undetermined'));
    N.requestPermissionsAsync.mockResolvedValue(perm('granted'));
    expect(await ensureNotificationPermission()).toBe('granted');
    expect(N.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it('does not re-request when denied', async () => {
    N.getPermissionsAsync.mockResolvedValue(perm('denied'));
    expect(await ensureNotificationPermission()).toBe('denied');
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
  });
});
