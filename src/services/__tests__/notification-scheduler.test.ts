import * as Notifications from 'expo-notifications';

import type { PlannedAlert } from '@/domain/alert-plan';
import { initI18n } from '@/i18n';

import { createNotificationScheduler, notificationActions, registerNotificationCategory } from '../notification-scheduler';
import { telemetry } from '../telemetry';

jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DATE: 'date' },
  AndroidImportance: { HIGH: 4 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn().mockResolvedValue(null),
  setNotificationCategoryAsync: jest.fn().mockResolvedValue({}),
  getAllScheduledNotificationsAsync: jest.fn().mockResolvedValue([]),
  scheduleNotificationAsync: jest.fn().mockResolvedValue('id'),
  cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
  getPresentedNotificationsAsync: jest.fn().mockResolvedValue([]),
  dismissNotificationAsync: jest.fn().mockResolvedValue(undefined),
}));

const N = jest.mocked(Notifications);

const alert = (id: string, fireAt: number, over: Partial<PlannedAlert> = {}): PlannedAlert => ({
  id,
  reminderId: 'r1',
  occurrenceScheduledAt: fireAt,
  fireAt,
  title: 'Pills',
  body: null,
  mode: 'notification',
  snoozeMinutes: 10,
  snoozeCount: 0,
  ...over,
});

const scheduled = (a: PlannedAlert) =>
  ({
    identifier: a.id,
    content: { title: a.title, body: a.body, data: { occurrenceId: a.id, reminderId: a.reminderId, fireAt: a.fireAt } },
    trigger: null,
  }) as unknown as Notifications.NotificationRequest;

beforeAll(() => initI18n('en'));
beforeEach(() => {
  jest.clearAllMocks();
  N.getAllScheduledNotificationsAsync.mockResolvedValue([]);
  N.getPresentedNotificationsAsync.mockResolvedValue([]);
});

const NONE = new Set<string>();
const presented = (identifier: string, data: unknown) =>
  ({ date: 1, request: { identifier, content: { data }, trigger: null } }) as unknown as Notifications.Notification;

describe('notification scheduler', () => {
  it('does not support alarms yet', () => {
    expect(createNotificationScheduler().isAlarmSupported()).toBe(false);
  });

  it('schedules every planned alert with DATE triggers and the reminder category', async () => {
    await createNotificationScheduler().apply([alert('a@1', 1000), alert('b@2', 2000, { body: 'note' })], NONE);
    expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
    expect(N.scheduleNotificationAsync).toHaveBeenCalledWith({
      identifier: 'a@1',
      content: {
        title: 'Pills',
        body: undefined,
        categoryIdentifier: 'reminder',
        data: { occurrenceId: 'a@1', reminderId: 'r1', fireAt: 1000 },
      },
      trigger: { type: 'date', date: 1000, channelId: 'reminders' },
    });
    expect(N.scheduleNotificationAsync.mock.calls[1][0].content.body).toBe('note');
  });

  it('cancels and reschedules an alert whose fireAt changed', async () => {
    N.getAllScheduledNotificationsAsync.mockResolvedValue([scheduled(alert('a@1', 1000))]);
    await createNotificationScheduler().apply([alert('a@1', 5000)], NONE);
    expect(N.cancelScheduledNotificationAsync).toHaveBeenCalledWith('a@1');
    expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
  });

  it('cancels and reschedules an alert whose title changed', async () => {
    N.getAllScheduledNotificationsAsync.mockResolvedValue([scheduled(alert('a@1', 1000))]);
    await createNotificationScheduler().apply([alert('a@1', 1000, { title: 'New' })], NONE);
    expect(N.cancelScheduledNotificationAsync).toHaveBeenCalledWith('a@1');
    expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
  });

  it('leaves identical alerts untouched', async () => {
    N.getAllScheduledNotificationsAsync.mockResolvedValue([scheduled(alert('a@1', 1000))]);
    await createNotificationScheduler().apply([alert('a@1', 1000)], NONE);
    expect(N.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('cancels scheduled ids that are not in the plan', async () => {
    N.getAllScheduledNotificationsAsync.mockResolvedValue([scheduled(alert('old@1', 1000))]);
    await createNotificationScheduler().apply([], NONE);
    expect(N.cancelScheduledNotificationAsync).toHaveBeenCalledWith('old@1');
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('lists the occurrence ids of presented banners of ours (foreign ones are skipped)', async () => {
    N.getPresentedNotificationsAsync.mockResolvedValue([
      presented('a@1', { occurrenceId: 'a@1' }),
      presented('foreign', { other: true }),
    ]);
    expect(await createNotificationScheduler().presentedOccurrenceIds()).toEqual(['a@1']);
  });

  it('dismisses exactly the banners whose occurrence id it is given', async () => {
    N.getPresentedNotificationsAsync.mockResolvedValue([
      presented('done@1', { occurrenceId: 'done@1' }),
      presented('lookahead@2', { occurrenceId: 'lookahead@2' }),
      presented('foreign', { other: true }),
    ]);
    await createNotificationScheduler().apply([], new Set(['done@1']));
    expect(N.dismissNotificationAsync).toHaveBeenCalledTimes(1);
    expect(N.dismissNotificationAsync).toHaveBeenCalledWith('done@1');
  });

  it('does not touch the tray when there is nothing to dismiss', async () => {
    await createNotificationScheduler().apply([], NONE);
    expect(N.getPresentedNotificationsAsync).not.toHaveBeenCalled();
  });

  it('reports a failure to list presented banners without throwing', async () => {
    const spy = jest.spyOn(telemetry, 'captureException');
    N.getPresentedNotificationsAsync.mockRejectedValueOnce(new Error('boom'));
    await expect(createNotificationScheduler().presentedOccurrenceIds()).resolves.toEqual([]);
    N.getPresentedNotificationsAsync.mockRejectedValueOnce(new Error('boom'));
    await expect(createNotificationScheduler().apply([], new Set(['x@1']))).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalledWith(expect.any(Error), { op: 'notification.presented' });
  });

  it('reports native failures to telemetry without throwing', async () => {
    const spy = jest.spyOn(telemetry, 'captureException');
    N.scheduleNotificationAsync.mockRejectedValueOnce(new Error('boom'));
    await expect(createNotificationScheduler().apply([alert('a@1', 1000)], NONE)).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalled();
  });

  it('registers the category with localized Done/Snooze buttons for this platform (iOS in tests)', async () => {
    await registerNotificationCategory();
    expect(N.setNotificationCategoryAsync).toHaveBeenCalledWith('reminder', [
      { identifier: 'done', buttonTitle: 'Done', options: { opensAppToForeground: false } },
      { identifier: 'snooze', buttonTitle: 'Snooze', options: { opensAppToForeground: true } },
    ]);
  });

  it('iOS: Snooze opens the app (it must re-schedule the re-ring); Done stays in background', () => {
    expect(notificationActions('ios').map((a) => [a.identifier, a.options?.opensAppToForeground])).toEqual([
      ['done', false],
      ['snooze', true],
    ]);
  });

  it('Android: both actions stay in background (the headless task applies them)', () => {
    expect(notificationActions('android').map((a) => [a.identifier, a.options?.opensAppToForeground])).toEqual([
      ['done', false],
      ['snooze', false],
    ]);
  });
});
