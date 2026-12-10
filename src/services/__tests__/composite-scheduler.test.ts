import * as AlarmKit from '@modules/alarm-kit';
import { Platform } from 'react-native';

import type { PlannedAlert } from '@/domain/alert-plan';

import type { AlertScheduler } from '../alert-scheduler';
import type { AlarmScheduler } from '../alarm-scheduler';
import { createCompositeScheduler } from '../composite-scheduler';

jest.mock('@modules/alarm-kit', () => ({
  isSupported: jest.fn(() => true),
  getAuthorization: jest.fn(() => 'authorized'),
  pendingWidgetDone: jest.fn(() => []),
}));

const K = jest.mocked(AlarmKit);

const alert = (id: string, mode: PlannedAlert['mode']): PlannedAlert => ({
  id,
  reminderId: id.split('@')[0],
  occurrenceScheduledAt: 1000,
  fireAt: 1000,
  title: 'T',
  body: null,
  mode,
  snoozeMinutes: 10,
  snoozeCount: 0,
});

function setup() {
  const calls: string[] = [];
  const notifications = {
    isAlarmSupported: jest.fn(() => false),
    presentedOccurrenceIds: jest.fn(() => Promise.resolve(['n@1'])),
    apply: jest.fn(async (_p: PlannedAlert[], _d: ReadonlySet<string>) => void calls.push('notifications.apply')),
  } satisfies AlertScheduler;
  const alarms = {
    apply: jest.fn(async (_p: PlannedAlert[]): Promise<PlannedAlert[]> => {
      calls.push('alarms.apply');
      return [];
    }),
    stop: jest.fn(async (_ids: string[]) => void calls.push('alarms.stop')),
  } satisfies AlarmScheduler;
  return { calls, notifications, alarms, composite: createCompositeScheduler(notifications, alarms) };
}

const plan = [alert('a@1', 'alarm'), alert('n@1', 'notification'), alert('b@1', 'both')];

beforeEach(() => {
  jest.clearAllMocks();
  K.isSupported.mockReturnValue(true);
  K.getAuthorization.mockReturnValue('authorized');
});

describe('createCompositeScheduler', () => {
  it('never schedules again what was marked done on the widget and is not applied yet', async () => {
    K.pendingWidgetDone.mockReturnValue([{ occurrenceId: 'b@1', at: 5 }]);
    const { notifications, alarms, composite } = setup();
    await composite.apply(plan, new Set());
    expect(alarms.apply).toHaveBeenCalledWith([plan[0]]);
    expect(notifications.apply).toHaveBeenCalledWith([plan[1]], new Set());
    K.pendingWidgetDone.mockReturnValue([]);
  });

  it('routes alarm alerts to alarms, notification alerts to notifications, and Both to both', async () => {
    const { notifications, alarms, composite } = setup();
    await composite.apply(plan, new Set());
    // Both rings the alarm and posts the notification at the same time.
    expect(notifications.apply).toHaveBeenCalledWith([plan[1], plan[2]], new Set());
    expect(alarms.apply).toHaveBeenCalledWith([plan[0], plan[2]]);
  });

  it.each([
    ['unsupported (iOS < 26)', false, 'unsupported'],
    ['denied', true, 'denied'],
    ['not determined yet (cannot schedule)', true, 'notDetermined'],
  ] as const)('falls back to notifications for every alert when alarms are %s', async (_l, supported, auth) => {
    K.isSupported.mockReturnValue(supported);
    K.getAuthorization.mockReturnValue(auth);
    const { notifications, alarms, composite } = setup();
    await composite.apply(plan, new Set());
    expect(notifications.apply).toHaveBeenCalledWith(plan, new Set());
    // Supported but unusable: clear any alarm left from before (e.g. permission revoked).
    if (supported) expect(alarms.apply).toHaveBeenCalledWith([]);
    else expect(alarms.apply).not.toHaveBeenCalled();
  });

  it('on Android, exact alarms / full-screen / channel off (denied) send Alarm and Both as notifications', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    K.getAuthorization.mockReturnValue('denied');
    const { notifications, alarms, composite } = setup();
    await composite.apply(plan, new Set());
    expect(notifications.apply).toHaveBeenCalledWith(plan, new Set());
    expect(alarms.apply).toHaveBeenCalledWith([]);
    jest.restoreAllMocks();
  });

  it('isAlarmSupported is true when supported and not denied', () => {
    const { composite } = setup();
    expect(composite.isAlarmSupported()).toBe(true);
    K.getAuthorization.mockReturnValue('notDetermined');
    expect(composite.isAlarmSupported()).toBe(true);
    K.getAuthorization.mockReturnValue('denied');
    expect(composite.isAlarmSupported()).toBe(false);
    K.getAuthorization.mockReturnValue('authorized');
    K.isSupported.mockReturnValue(false);
    expect(composite.isAlarmSupported()).toBe(false);
  });

  it('an alarm AlarmKit failed to schedule is sent as a notification instead; the others are not', async () => {
    const { calls, notifications, alarms, composite } = setup();
    alarms.apply.mockImplementationOnce(async () => {
      calls.push('alarms.apply');
      return [plan[0]];
    });
    await composite.apply(plan, new Set());
    expect(notifications.apply).toHaveBeenCalledWith([plan[0], plan[1], plan[2]], new Set());
    expect(calls.indexOf('alarms.apply')).toBeLessThan(calls.indexOf('notifications.apply'));
  });

  it('presented occurrences come from notifications', async () => {
    const { composite } = setup();
    expect(await composite.presentedOccurrenceIds()).toEqual(['n@1']);
  });

  it('dismiss goes to notifications and stops those alarms first — except alarms the plan still wants', async () => {
    const { calls, notifications, alarms, composite } = setup();
    // b@1 was snoozed (settled banner, re-ring ahead): its alarm must not be stopped.
    const dismiss = new Set(['done@1', 'b@1']);
    await composite.apply(plan, dismiss);
    expect(notifications.apply).toHaveBeenCalledWith([plan[1], plan[2]], dismiss);
    expect(alarms.stop).toHaveBeenCalledWith(['done@1']);
    expect(calls.indexOf('alarms.stop')).toBeLessThan(calls.indexOf('alarms.apply'));
  });

  it('stops nothing when nothing is dismissed', async () => {
    const { alarms, composite } = setup();
    await composite.apply(plan, new Set());
    expect(alarms.stop).not.toHaveBeenCalled();
  });
});
