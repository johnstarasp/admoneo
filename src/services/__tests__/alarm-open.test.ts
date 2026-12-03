import * as AlarmKit from '@modules/alarm-kit';
import type { AlarmAction, AlertingAlarm } from '@modules/alarm-kit';
import Storage from 'expo-sqlite/kv-store';
import { AppState, Platform } from 'react-native';

import type { Occurrence, Reminder } from '@/domain/types';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';

import {
  alarmOpenNavigation,
  decideAlarmOpen,
  occurrenceStillPending,
  noteAlarmStops,
  noteNotificationOpen,
  openFromAlarm,
  recentlyOpenedFromAlarm,
  resetAlarmOpenForTests,
  type AlarmOpenInput,
  type AlarmOpenTarget,
} from '../alarm-open';
import type { ReminderService } from '../reminder-service';
import { telemetry } from '../telemetry';

jest.mock('@modules/alarm-kit', () => ({ currentAlerting: jest.fn(() => Promise.resolve(null)) }));
jest.mock('../telemetry', () => ({ telemetry: { captureException: jest.fn() } }));

const K = jest.mocked(AlarmKit);
const NOW = 1_800_000_000_000;
const ringing: AlertingAlarm = { occurrenceId: 'r1@1799999940000', reminderId: 'r1', fireAt: 1_799_999_940_000 };
const stopOf = (occurrenceId: string, at: number): AlarmAction => ({
  key: `${occurrenceId}:stop:${at}`,
  occurrenceId,
  action: 'stop',
  at,
});

/** jest-expo mocks AppState.currentState as a function; give it a plain value per test. */
function setAppState(state: string): void {
  Object.defineProperty(AppState, 'currentState', { value: state, configurable: true, writable: true });
}

const base: AlarmOpenInput = {
  platform: 'ios',
  now: NOW,
  alerting: null,
  stops: [],
  handled: [],
  notificationOpenedAt: null,
};

describe('decideAlarmOpen', () => {
  it('alerting → opens the ringing reminder, keyed by occurrence and fire time', () => {
    expect(decideAlarmOpen({ ...base, alerting: ringing })).toEqual({
      reminderId: 'r1',
      occurrenceId: ringing.occurrenceId,
      key: `ring:${ringing.occurrenceId}:${ringing.fireAt}`,
    });
  });

  it('recent stop (≤ 2 min) → opens that reminder; the newest stop wins', () => {
    const older = stopOf('r2@1', NOW - 90_000);
    const newer = stopOf('team:r3@2', NOW - 30_000);
    expect(decideAlarmOpen({ ...base, stops: [older, newer] })).toEqual({
      reminderId: 'team:r3',
      occurrenceId: 'team:r3@2',
      key: `stop:${newer.key}`,
    });
    expect(decideAlarmOpen({ ...base, stops: [stopOf('r2@1', NOW - 120_000)] })?.reminderId).toBe('r2');
  });

  it('stale stop (> 2 min) or a snooze → nothing', () => {
    expect(decideAlarmOpen({ ...base, stops: [stopOf('r2@1', NOW - 120_001)] })).toBeNull();
    const snooze: AlarmAction = { ...stopOf('r2@1', NOW - 1_000), action: 'snooze' };
    expect(decideAlarmOpen({ ...base, stops: [snooze] })).toBeNull();
  });

  it('none → nothing', () => {
    expect(decideAlarmOpen(base)).toBeNull();
  });

  it('dedupes: a handled ring or stop never opens twice', () => {
    const ringKey = `ring:${ringing.occurrenceId}:${ringing.fireAt}`;
    expect(
      decideAlarmOpen({ ...base, alerting: ringing, handled: [{ key: ringKey, occurrenceId: ringing.occurrenceId, at: NOW - 5_000 }] }),
    ).toBeNull();
    const stop = stopOf('r2@1', NOW - 10_000);
    expect(
      decideAlarmOpen({ ...base, stops: [stop], handled: [{ key: `stop:${stop.key}`, occurrenceId: 'r2@1', at: NOW - 5_000 }] }),
    ).toBeNull();
  });

  it('a stop after the app already opened for that ring is the same event', () => {
    const stop = stopOf(ringing.occurrenceId, NOW - 10_000);
    const handled = [{ key: `ring:${ringing.occurrenceId}:${ringing.fireAt}`, occurrenceId: ringing.occurrenceId, at: NOW - 40_000 }];
    expect(decideAlarmOpen({ ...base, stops: [stop], handled })).toBeNull();
  });

  it('a stop of an occurrence whose ring was ever handled is the same event, however long it rang', () => {
    const stop = stopOf(ringing.occurrenceId, NOW - 10_000);
    const handled = [{ key: `ring:${ringing.occurrenceId}:${ringing.fireAt}`, occurrenceId: ringing.occurrenceId, at: NOW - 600_000 }];
    expect(decideAlarmOpen({ ...base, stops: [stop], handled })).toBeNull();
    // A ring of another occurrence does not count.
    const other = [{ key: 'ring:r9@1:1', occurrenceId: 'r9@1', at: NOW - 5_000 }];
    expect(decideAlarmOpen({ ...base, stops: [stop], handled: other })?.occurrenceId).toBe(ringing.occurrenceId);
  });

  it('a snoozed re-ring of a handled occurrence is a new event (new fire time)', () => {
    const handled = [{ key: `ring:${ringing.occurrenceId}:${ringing.fireAt}`, occurrenceId: ringing.occurrenceId, at: NOW - 600_000 }];
    const reRing = { ...ringing, fireAt: ringing.fireAt + 600_000 };
    expect(decideAlarmOpen({ ...base, alerting: reRing, handled })?.key).toBe(`ring:${ringing.occurrenceId}:${reRing.fireAt}`);
  });

  it('never on Android', () => {
    expect(decideAlarmOpen({ ...base, platform: 'android', alerting: ringing, stops: [stopOf('r2@1', NOW)] })).toBeNull();
  });

  it('a notification tap that just opened the app wins', () => {
    expect(decideAlarmOpen({ ...base, alerting: ringing, notificationOpenedAt: NOW - 2_000 })).toBeNull();
    expect(decideAlarmOpen({ ...base, alerting: ringing, notificationOpenedAt: NOW - 60_000 })?.reminderId).toBe('r1');
  });
});

const pending = () => Promise.resolve(true);

describe('occurrenceStillPending', () => {
  const target: AlarmOpenTarget = { reminderId: 'r1', occurrenceId: 'r1@100', key: 'ring:r1@100:100' };
  const serviceWith = (reminder: Reminder | null, occurrences: Occurrence[]) =>
    ({
      get: jest.fn(() => Promise.resolve(reminder)),
      loadReminderOccurrences: jest.fn(() => Promise.resolve(occurrences)),
    }) as unknown as ReminderService;
  const occ = (id: string, status: Occurrence['status']) => makeOccurrence({ id, reminderId: 'r1', status });

  it('true while that occurrence is pending', async () => {
    await expect(occurrenceStillPending(serviceWith(makeReminder({ id: 'r1' }), [occ('r1@100', 'pending')]), target)).resolves.toBe(true);
  });

  it('false when it is already done and the next one is pending', async () => {
    const s = serviceWith(makeReminder({ id: 'r1' }), [occ('r1@100', 'done'), occ('r1@200', 'pending')]);
    await expect(occurrenceStillPending(s, target)).resolves.toBe(false);
  });

  it('false when the reminder was deleted', async () => {
    await expect(occurrenceStillPending(serviceWith(null, []), target)).resolves.toBe(false);
  });
});

describe('alarmOpenNavigation (no duplicate screen)', () => {
  const target: AlarmOpenTarget = { reminderId: 'r1', occurrenceId: 'r1@100', key: 'k' };
  const href = { pathname: '/reminder/[id]', params: { id: 'r1', focus: 'done', occurrence: 'r1@100' } };

  it('elsewhere → push the reminder with the occurrence', () => {
    expect(alarmOpenNavigation('/', target)).toEqual({ kind: 'push', href });
    expect(alarmOpenNavigation('/reminder/r2', target)).toEqual({ kind: 'push', href });
  });

  it('already on that reminder → update its params in place', () => {
    expect(alarmOpenNavigation('/reminder/r1', target)).toEqual({
      kind: 'setParams',
      params: { focus: 'done', occurrence: 'r1@100' },
    });
  });

  it('on any add/edit form → stay put (never discard unsaved edits)', () => {
    expect(alarmOpenNavigation('/reminder/r1/edit', target)).toEqual({ kind: 'none' });
    expect(alarmOpenNavigation('/reminder/r2/edit', target)).toEqual({ kind: 'none' });
    expect(alarmOpenNavigation('/reminder/new', target)).toEqual({ kind: 'none' });
  });
});

describe('openFromAlarm', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (Storage as unknown as { clear(): void }).clear();
    resetAlarmOpenForTests();
    jest.replaceProperty(Platform, 'OS', 'ios');
    setAppState('active');
    K.currentAlerting.mockResolvedValue(null);
  });
  afterEach(() => jest.restoreAllMocks());

  it('navigates to the ringing reminder once per ring, even across overlapping calls', async () => {
    K.currentAlerting.mockResolvedValue(ringing);
    const navigate = jest.fn();
    await Promise.all([openFromAlarm(navigate, pending, () => NOW), openFromAlarm(navigate, pending, () => NOW)]);
    await openFromAlarm(navigate, pending, () => NOW + 30_000);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ reminderId: 'r1', occurrenceId: ringing.occurrenceId }));
    expect(recentlyOpenedFromAlarm('r1', NOW + 1_000)).toBe(true);
    expect(recentlyOpenedFromAlarm('r1', NOW + 60_000)).toBe(false);
  });

  it('navigates for a drained Stop tapped in the last 2 minutes', async () => {
    noteAlarmStops([stopOf('r2@1', NOW - 20_000), { ...stopOf('r9@1', NOW), action: 'snooze' }]);
    const navigate = jest.fn();
    await openFromAlarm(navigate, pending, () => NOW);
    await openFromAlarm(navigate, pending, () => NOW + 1_000);
    expect(navigate.mock.calls.map(([t]: [AlarmOpenTarget]) => t.occurrenceId)).toEqual(['r2@1']);
  });

  it('does not navigate when the occurrence is no longer pending (done, skipped, deleted)', async () => {
    K.currentAlerting.mockResolvedValue(ringing);
    const navigate = jest.fn();
    const notPending = jest.fn(() => Promise.resolve(false));
    await openFromAlarm(navigate, notPending, () => NOW);
    expect(notPending).toHaveBeenCalledWith(expect.objectContaining({ occurrenceId: ringing.occurrenceId }));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('does nothing after a notification tap, in the background, or on Android', async () => {
    K.currentAlerting.mockResolvedValue(ringing);
    const navigate = jest.fn();
    noteNotificationOpen(NOW);
    await openFromAlarm(navigate, pending, () => NOW + 1_000);
    resetAlarmOpenForTests();
    setAppState('background');
    await openFromAlarm(navigate, pending, () => NOW);
    setAppState('active');
    jest.replaceProperty(Platform, 'OS', 'android');
    await openFromAlarm(navigate, pending, () => NOW);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('never throws: a native failure is reported', async () => {
    const failure = new Error('native');
    K.currentAlerting.mockRejectedValueOnce(failure);
    await expect(openFromAlarm(jest.fn(), pending, () => NOW)).resolves.toBeNull();
    expect(telemetry.captureException).toHaveBeenCalledWith(failure, { op: 'alarm.open' });
  });
});
