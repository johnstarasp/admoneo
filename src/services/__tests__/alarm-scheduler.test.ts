import * as AlarmKit from '@modules/alarm-kit';

import type { PlannedAlert } from '@/domain/alert-plan';
import { initI18n } from '@/i18n';
import el from '@/i18n/locales/el.json';
import en from '@/i18n/locales/en.json';

import { createAlarmScheduler } from '../alarm-scheduler';
import { telemetry } from '../telemetry';

jest.mock('@modules/alarm-kit', () => ({
  sync: jest.fn(() => Promise.resolve()),
  stop: jest.fn(() => Promise.resolve()),
}));
jest.mock('../telemetry', () => ({ telemetry: { captureException: jest.fn() } }));

const K = jest.mocked(AlarmKit);

const alert = (id: string, fireAt: number, over: Partial<PlannedAlert> = {}): PlannedAlert => ({
  id,
  reminderId: 'r1',
  occurrenceScheduledAt: fireAt,
  fireAt,
  title: 'Pills',
  body: 'with water',
  mode: 'alarm',
  snoozeMinutes: 15,
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  initI18n('en');
});

describe('createAlarmScheduler', () => {
  it('syncs every alarm alert with localized labels and its snooze length', async () => {
    await createAlarmScheduler().apply([alert('r1@1', 1000), alert('r2@2', 2000, { reminderId: 'r2', mode: 'both', snoozeMinutes: 5 })]);
    const labels = { stop: en.alarm.stop, snooze: en.alarm.snooze, bothDone: en.notification.done, bothSnooze: en.notification.snooze };
    expect(K.sync).toHaveBeenCalledWith([
      { occurrenceId: 'r1@1', reminderId: 'r1', fireAt: 1000, title: 'Pills', mode: 'alarm', snoozeMinutes: 15, labels },
      { occurrenceId: 'r2@2', reminderId: 'r2', fireAt: 2000, title: 'Pills', mode: 'both', snoozeMinutes: 5, labels },
    ]);
  });

  it('uses the current language (Greek)', async () => {
    initI18n('el');
    await createAlarmScheduler().apply([alert('r1@1', 1000)]);
    expect(K.sync.mock.calls[0][0][0].labels).toEqual({
      stop: el.alarm.stop,
      snooze: el.alarm.snooze,
      bothDone: el.notification.done,
      bothSnooze: el.notification.snooze,
    });
  });

  it('never syncs a notification-mode alert as an alarm', async () => {
    await createAlarmScheduler().apply([alert('r1@1', 1000, { mode: 'notification' })]);
    expect(K.sync).toHaveBeenCalledWith([]);
  });

  it('reports a native sync failure instead of throwing', async () => {
    const boom = new Error('schedule failed');
    K.sync.mockRejectedValueOnce(boom);
    await expect(createAlarmScheduler().apply([alert('r1@1', 1000)])).resolves.toBeUndefined();
    expect(telemetry.captureException).toHaveBeenCalledWith(boom, { op: 'alarm.sync' });
  });

  it('stop silences the given occurrences; nothing to do for none', async () => {
    const s = createAlarmScheduler();
    await s.stop(['r1@1', 'r2@2']);
    await s.stop([]);
    expect(K.stop).toHaveBeenCalledTimes(1);
    expect(K.stop).toHaveBeenCalledWith(['r1@1', 'r2@2']);
  });
});
