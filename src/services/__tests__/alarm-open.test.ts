import * as AlarmKit from '@modules/alarm-kit';
import type { AlarmAction, AlertingAlarm } from '@modules/alarm-kit';
import Storage from 'expo-sqlite/kv-store';
import { AppState, Platform } from 'react-native';

import {
  decideAlarmOpen,
  noteAlarmStops,
  noteNotificationOpen,
  openFromAlarm,
  recentlyOpenedFromAlarm,
  resetAlarmOpenForTests,
  type AlarmOpenInput,
} from '../alarm-open';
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
    await Promise.all([openFromAlarm(navigate, () => NOW), openFromAlarm(navigate, () => NOW)]);
    await openFromAlarm(navigate, () => NOW + 30_000);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith('r1');
    expect(recentlyOpenedFromAlarm('r1', NOW + 1_000)).toBe(true);
    expect(recentlyOpenedFromAlarm('r1', NOW + 60_000)).toBe(false);
  });

  it('navigates for a drained Stop tapped in the last 2 minutes', async () => {
    noteAlarmStops([stopOf('r2@1', NOW - 20_000), { ...stopOf('r9@1', NOW), action: 'snooze' }]);
    const navigate = jest.fn();
    await openFromAlarm(navigate, () => NOW);
    await openFromAlarm(navigate, () => NOW + 1_000);
    expect(navigate.mock.calls).toEqual([['r2']]);
  });

  it('does nothing after a notification tap, in the background, or on Android', async () => {
    K.currentAlerting.mockResolvedValue(ringing);
    const navigate = jest.fn();
    noteNotificationOpen(NOW);
    await openFromAlarm(navigate, () => NOW + 1_000);
    resetAlarmOpenForTests();
    setAppState('background');
    await openFromAlarm(navigate, () => NOW);
    setAppState('active');
    jest.replaceProperty(Platform, 'OS', 'android');
    await openFromAlarm(navigate, () => NOW);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('never throws: a native failure is reported', async () => {
    const failure = new Error('native');
    K.currentAlerting.mockRejectedValueOnce(failure);
    await expect(openFromAlarm(jest.fn(), () => NOW)).resolves.toBeNull();
    expect(telemetry.captureException).toHaveBeenCalledWith(failure, { op: 'alarm.open' });
  });
});
