import * as AlarmKit from '@modules/alarm-kit';

import { ensureAlarmPermission, getAlarmAuthorization } from '../alarm-permissions';

jest.mock('@modules/alarm-kit', () => ({
  getAuthorization: jest.fn(),
  requestAuthorization: jest.fn(() => Promise.resolve('authorized')),
}));

const K = jest.mocked(AlarmKit);

beforeEach(() => jest.clearAllMocks());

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
  });

  it('getAlarmAuthorization reads the current state', () => {
    K.getAuthorization.mockReturnValue('authorized');
    expect(getAlarmAuthorization()).toBe('authorized');
  });
});
