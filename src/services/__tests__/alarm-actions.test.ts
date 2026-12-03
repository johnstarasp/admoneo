import * as AlarmKit from '@modules/alarm-kit';
import type { AlarmAction } from '@modules/alarm-kit';
import Storage from 'expo-sqlite/kv-store';

import { loggedEvents } from '@test/support/analytics-guard';

import { drainAlarmActions, registerAlarmActions } from '../alarm-actions';
import { noteAlarmStops } from '../alarm-open';
import type { ReminderService } from '../reminder-service';
import { telemetry } from '../telemetry';

jest.mock('@modules/alarm-kit', () => ({
  toAlarmAction: jest.requireActual<typeof import('@modules/alarm-kit')>('@modules/alarm-kit').toAlarmAction,
  drainActions: jest.fn(() => Promise.resolve([])),
  addActionListener: jest.fn(() => ({ remove: jest.fn() })),
}));
jest.mock('../telemetry', () => ({ telemetry: { captureException: jest.fn() } }));
jest.mock('../alarm-open', () => ({ noteAlarmStops: jest.fn() }));

const K = jest.mocked(AlarmKit);

const snoozeAction: AlarmAction = { key: 'k1', occurrenceId: 'r1@100', action: 'snooze', at: 5_000 };
const stopAction: AlarmAction = { key: 'k2', occurrenceId: 'r1@100', action: 'stop', at: 6_000 };
const doneAction: AlarmAction = { key: 'k3', occurrenceId: 'r1@100', action: 'done', at: 7_000 };

/** Models the service's contract: a snooze carrying an action key applies at most once per key. */
const makeService = () => {
  const applied = new Set<string>();
  const service = {
    snooze: jest.fn(async (_id: string, o?: { at?: number; actionKey?: string }) => {
      if (o?.actionKey && applied.has(o.actionKey)) return 'duplicate' as const;
      if (o?.actionKey) applied.add(o.actionKey);
      return 'snoozed' as const;
    }),
    markDone: jest.fn(async (_id: string, o?: { actionKey?: string }) => {
      if (o?.actionKey && applied.has(o.actionKey)) return 'duplicate' as const;
      if (o?.actionKey) applied.add(o.actionKey);
      return 'done' as const;
    }),
  };
  return { service, typed: service as unknown as ReminderService };
};

const flush = () => new Promise((r) => setImmediate(r));

beforeEach(() => {
  jest.clearAllMocks();
  (Storage as unknown as { clear(): void }).clear();
  K.drainActions.mockResolvedValue([]);
});

describe('drainAlarmActions', () => {
  it('hands every drained action to the alarm-open navigator (it keeps the recent stops)', async () => {
    const { typed } = makeService();
    K.drainActions.mockResolvedValueOnce([snoozeAction, stopAction]);
    await drainAlarmActions(typed);
    expect(noteAlarmStops).toHaveBeenCalledWith([snoozeAction, stopAction]);
  });

  it('snooze → service.snooze at the time it was tapped, logged with source alarm', async () => {
    const { service, typed } = makeService();
    K.drainActions.mockResolvedValueOnce([snoozeAction]);
    expect(await drainAlarmActions(typed)).toBe(1);
    expect(service.snooze).toHaveBeenCalledWith('r1@100', { at: 5_000, actionKey: 'alarm:k1' });
    expect(loggedEvents()).toEqual([['reminder_snoozed', { source: 'alarm' }]]);
  });

  it('an ignored snooze is not logged as a snooze', async () => {
    const { service, typed } = makeService();
    service.snooze.mockResolvedValueOnce('ignored' as never);
    K.drainActions.mockResolvedValueOnce([snoozeAction]);
    await drainAlarmActions(typed);
    expect(loggedEvents()).toEqual([]);
  });

  it('stop → no data change and nothing logged', async () => {
    const { service, typed } = makeService();
    K.drainActions.mockResolvedValueOnce([stopAction]);
    expect(await drainAlarmActions(typed)).toBe(1);
    expect(service.snooze).not.toHaveBeenCalled();
    expect(service.markDone).not.toHaveBeenCalled();
    expect(loggedEvents()).toEqual([]);
  });

  it('done (Android) → service.markDone with its action key, logged reminder_done with source alarm', async () => {
    const { service, typed } = makeService();
    K.drainActions.mockResolvedValueOnce([doneAction]);
    expect(await drainAlarmActions(typed)).toBe(1);
    expect(service.markDone).toHaveBeenCalledWith('r1@100', { actionKey: 'alarm:k3' });
    expect(service.snooze).not.toHaveBeenCalled();
    expect(loggedEvents()).toEqual([['reminder_done', { source: 'alarm' }]]);
  });

  it('a done drained twice marks the occurrence done once and logs once', async () => {
    const { service, typed } = makeService();
    K.drainActions.mockResolvedValueOnce([doneAction]).mockResolvedValueOnce([doneAction]);
    expect(await drainAlarmActions(typed)).toBe(1);
    expect(await drainAlarmActions(typed)).toBe(0);
    expect(service.markDone).toHaveBeenCalledTimes(2);
    expect(loggedEvents()).toEqual([['reminder_done', { source: 'alarm' }]]);
  });

  it('an ignored done (already settled) is not logged', async () => {
    const { service, typed } = makeService();
    service.markDone.mockResolvedValueOnce('ignored' as never);
    K.drainActions.mockResolvedValueOnce([doneAction]);
    await drainAlarmActions(typed);
    expect(loggedEvents()).toEqual([]);
  });

  it('a failed done is reported, kept and retried on the next drain', async () => {
    const { service, typed } = makeService();
    service.markDone.mockRejectedValueOnce(new Error('db'));
    K.drainActions.mockResolvedValueOnce([doneAction]);
    expect(await drainAlarmActions(typed)).toBe(0);
    expect(await drainAlarmActions(typed)).toBe(1);
    expect(await drainAlarmActions(typed)).toBe(0);
    expect(loggedEvents()).toEqual([['reminder_done', { source: 'alarm' }]]);
  });

  it('applies the same action once across two drains', async () => {
    const { typed } = makeService();
    K.drainActions.mockResolvedValueOnce([snoozeAction]).mockResolvedValueOnce([snoozeAction]);
    expect(await drainAlarmActions(typed)).toBe(1);
    expect(await drainAlarmActions(typed)).toBe(0);
    expect(loggedEvents()).toHaveLength(1);
  });

  it('applies an action once across the live listener and the drain on start', async () => {
    const { service, typed } = makeService();
    let emit: (a: AlarmAction) => void = () => {};
    K.addActionListener.mockImplementationOnce((cb) => {
      emit = cb;
      return { remove: jest.fn() };
    });
    // Both the start drain and the listener-triggered drain see the action (worst case).
    K.drainActions.mockResolvedValueOnce([snoozeAction]).mockResolvedValueOnce([snoozeAction]);
    registerAlarmActions(typed);
    const start = drainAlarmActions(typed);
    emit(snoozeAction);
    await start;
    await flush();
    await flush();
    expect(K.drainActions).toHaveBeenCalledTimes(2);
    expect(service.snooze.mock.results.length).toBe(2);
    expect(loggedEvents()).toEqual([['reminder_snoozed', { source: 'alarm' }]]);
  });

  it('drains one at a time (a listener event during a drain waits for it)', async () => {
    const { typed } = makeService();
    let release: (a: AlarmAction[]) => void = () => {};
    K.drainActions.mockImplementationOnce(() => new Promise((r) => (release = r)));
    const first = drainAlarmActions(typed);
    const second = drainAlarmActions(typed);
    await flush();
    expect(K.drainActions).toHaveBeenCalledTimes(1);
    release([]);
    await Promise.all([first, second]);
    expect(K.drainActions).toHaveBeenCalledTimes(2);
  });

  it('a failed snooze is reported, kept and retried on the next drain (native already gave it up)', async () => {
    const { service, typed } = makeService();
    const boom = new Error('db');
    service.snooze.mockRejectedValueOnce(boom);
    K.drainActions.mockResolvedValueOnce([snoozeAction]);
    expect(await drainAlarmActions(typed)).toBe(0);
    expect(telemetry.captureException).toHaveBeenCalledWith(boom, { op: 'alarm.action' });
    expect(loggedEvents()).toEqual([]);
    expect(await drainAlarmActions(typed)).toBe(1);
    expect(await drainAlarmActions(typed)).toBe(0);
    expect(service.snooze).toHaveBeenCalledTimes(2);
    expect(loggedEvents()).toEqual([['reminder_snoozed', { source: 'alarm' }]]);
  });

  it('a crash after the snooze committed but before it was cleared re-applies as a duplicate, never twice', async () => {
    const { service, typed } = makeService();
    K.drainActions.mockResolvedValueOnce([snoozeAction]);
    // The snooze commits, then the process dies before the pending entry is removed.
    const real = service.snooze.getMockImplementation()!;
    service.snooze.mockImplementationOnce(async (id, o) => {
      await real(id, o);
      throw new Error('killed');
    });
    expect(await drainAlarmActions(typed)).toBe(0);
    expect(await drainAlarmActions(typed)).toBe(0); // retried: duplicate, then cleared
    expect(await drainAlarmActions(typed)).toBe(0);
    expect(service.snooze).toHaveBeenCalledTimes(2);
    expect(loggedEvents()).toEqual([]);
  });

  it('a native drain failure is reported and applies nothing', async () => {
    const { service, typed } = makeService();
    K.drainActions.mockRejectedValueOnce(new Error('native'));
    expect(await drainAlarmActions(typed)).toBe(0);
    expect(service.snooze).not.toHaveBeenCalled();
    expect(telemetry.captureException).toHaveBeenCalledWith(expect.any(Error), { op: 'alarm.drain' });
  });
});

describe('registerAlarmActions', () => {
  it('drains on each live action event and removes the listener on unsubscribe', async () => {
    const { typed } = makeService();
    const remove = jest.fn();
    let emit: (a: AlarmAction) => void = () => {};
    K.addActionListener.mockImplementationOnce((cb) => {
      emit = cb;
      return { remove };
    });
    const unsubscribe = registerAlarmActions(typed);
    emit(stopAction);
    await flush();
    expect(K.drainActions).toHaveBeenCalledTimes(1);
    unsubscribe();
    expect(remove).toHaveBeenCalled();
  });
});
