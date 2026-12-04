import * as Notifications from 'expo-notifications';
import Storage from 'expo-sqlite/kv-store';
import { AppState } from 'react-native';

import { loggedEvents } from '@test/support/analytics-guard';

import { noteNotificationOpen } from '../alarm-open';
import {
  applyResponseOnce,
  handleNotificationResponse,
  registerNotificationResponses,
  toResponseLike,
  type ResponseLike,
} from '../notification-responses';
import type { ReminderService } from '../reminder-service';

jest.mock('expo-notifications', () => ({
  DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
  addNotificationResponseReceivedListener: jest.fn(),
  getLastNotificationResponse: jest.fn(),
}));
const N = jest.mocked(Notifications);
jest.mock('../alarm-open', () => ({ noteNotificationOpen: jest.fn() }));

const response = (action: string, data: unknown = { occurrenceId: 'r1@100', reminderId: 'r1' }, id = 'n1') =>
  ({
    actionIdentifier: action,
    notification: { date: 123, request: { identifier: id, content: { data } } },
  }) as unknown as Notifications.NotificationResponse;

const makeService = () => {
  const service = { markDone: jest.fn().mockResolvedValue(undefined), snooze: jest.fn().mockResolvedValue(undefined), refresh: jest.fn().mockResolvedValue(undefined) };
  return { service, typed: service as unknown as ReminderService };
};

beforeEach(() => {
  jest.clearAllMocks();
  (Storage as unknown as { clear(): void }).clear();
  N.getLastNotificationResponse.mockReturnValue(null);
  N.addNotificationResponseReceivedListener.mockReturnValue({ remove: jest.fn() });
});

describe('handleNotificationResponse', () => {
  it('done -> markDone', async () => {
    const { service, typed } = makeService();
    expect(await handleNotificationResponse(response('done'), typed)).toBe('done');
    expect(service.markDone).toHaveBeenCalledWith('r1@100');
    expect(loggedEvents()).toEqual([['reminder_done', { source: 'notification' }]]);
  });

  it('snooze -> snooze', async () => {
    const { service, typed } = makeService();
    expect(await handleNotificationResponse(response('snooze'), typed)).toBe('snoozed');
    expect(service.snooze).toHaveBeenCalledWith('r1@100');
    expect(loggedEvents()).toEqual([['reminder_snoozed', { source: 'notification' }]]);
  });

  it('a failed action and a default tap log nothing', async () => {
    const { service, typed } = makeService();
    service.markDone.mockRejectedValueOnce(new Error('db'));
    await expect(handleNotificationResponse(response('done'), typed)).rejects.toThrow('db');
    await handleNotificationResponse(response(Notifications.DEFAULT_ACTION_IDENTIFIER), typed);
    expect(loggedEvents()).toEqual([]);
  });

  it('default tap -> opened', async () => {
    const { service, typed } = makeService();
    expect(await handleNotificationResponse(response(Notifications.DEFAULT_ACTION_IDENTIFIER), typed)).toBe('opened');
    expect(service.markDone).not.toHaveBeenCalled();
  });

  it('malformed data -> ignored', async () => {
    const { service, typed } = makeService();
    expect(await handleNotificationResponse(response('done', { nope: 1 }), typed)).toBe('ignored');
    expect(await handleNotificationResponse(response('done', null), typed)).toBe('ignored');
    expect(service.markDone).not.toHaveBeenCalled();
  });
});

describe('applyResponseOnce', () => {
  it('an action without an occurrence is not claimed, so a later path that sees it whole applies it', async () => {
    const { service, typed } = makeService();
    expect(await applyResponseOnce(response('done', { nope: 1 }) as ResponseLike, typed)).toBe('ignored');
    expect(await applyResponseOnce(response('done') as ResponseLike, typed)).toBe('done');
    expect(service.markDone).toHaveBeenCalledTimes(1);
  });
});

describe('toResponseLike', () => {
  it('parses the native dataString like the listener path, and rejects non-responses', () => {
    const raw = {
      actionIdentifier: 'done',
      notification: { date: 5, request: { identifier: 'n1', content: { title: 'x', dataString: '{"occurrenceId":"r1@100"}' } } },
    };
    expect(toResponseLike(raw)).toEqual({
      actionIdentifier: 'done',
      notification: { date: 5, request: { identifier: 'n1', content: { data: { occurrenceId: 'r1@100' } } } },
    });
    // data present but without an occurrence (e.g. an empty object): dataString still wins
    expect(
      toResponseLike({ ...raw, notification: { ...raw.notification, request: { ...raw.notification.request, content: { data: {}, dataString: '{"occurrenceId":"r1@100"}' } } } })
        ?.notification.request.content.data,
    ).toEqual({ occurrenceId: 'r1@100' });
    expect(toResponseLike({ notification: null, data: {} })).toBeNull();
    expect(toResponseLike(undefined)).toBeNull();
  });
});

describe('registerNotificationResponses', () => {
  it('applies the launch response exactly once across registrations', async () => {
    const { service, typed } = makeService();
    N.getLastNotificationResponse.mockReturnValue(response('done'));
    registerNotificationResponses(typed, jest.fn())();
    await Promise.resolve();
    await Promise.resolve();
    registerNotificationResponses(typed, jest.fn())();
    await Promise.resolve();
    await Promise.resolve();
    expect(service.markDone).toHaveBeenCalledTimes(1);
  });

  it('calls onOpen with the reminder id on a default tap', async () => {
    const { typed } = makeService();
    const onOpen = jest.fn();
    registerNotificationResponses(typed, onOpen);
    const listener = N.addNotificationResponseReceivedListener.mock.calls[0][0];
    listener(response(Notifications.DEFAULT_ACTION_IDENTIFIER));
    await new Promise((r) => setImmediate(r));
    expect(onOpen).toHaveBeenCalledWith('r1');
  });

  it('notes a notification open before the response is applied (so it wins over an alarm open)', () => {
    const { service, typed } = makeService();
    service.markDone.mockReturnValue(new Promise(() => undefined));
    registerNotificationResponses(typed, jest.fn());
    const listener = N.addNotificationResponseReceivedListener.mock.calls[0][0];
    listener(response('done'));
    expect(noteNotificationOpen).not.toHaveBeenCalled(); // an action button is not an open
    listener(response(Notifications.DEFAULT_ACTION_IDENTIFIER, undefined, 'n2'));
    expect(noteNotificationOpen).toHaveBeenCalledTimes(1); // synchronously, before any await
  });

  it('does not note an already-applied launch response as a new open', async () => {
    const { typed } = makeService();
    N.getLastNotificationResponse.mockReturnValue(response(Notifications.DEFAULT_ACTION_IDENTIFIER));
    registerNotificationResponses(typed, jest.fn())();
    await new Promise((r) => setImmediate(r));
    jest.mocked(noteNotificationOpen).mockClear();
    registerNotificationResponses(typed, jest.fn())();
    expect(noteNotificationOpen).not.toHaveBeenCalled();
  });

  it('tells beforeRefresh whether the app resumed from the background (inactive blips do not count)', async () => {
    const { typed } = makeService();
    const beforeRefresh = jest.fn(() => Promise.resolve());
    let cb: (s: string) => void = () => {};
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (s: string) => void) => {
      cb = fn;
      return { remove: jest.fn() };
    }) as never);
    registerNotificationResponses(typed, jest.fn(), beforeRefresh);
    cb('inactive'); // Control Center / Face ID / a system alert
    cb('active');
    cb('inactive');
    cb('background');
    cb('inactive');
    cb('active');
    cb('active');
    await new Promise((r) => setImmediate(r));
    expect(beforeRefresh.mock.calls).toEqual([[{ resumed: false }], [{ resumed: true }], [{ resumed: false }]]);
  });

  it('refreshes when the app becomes active, and unsubscribes both listeners', () => {
    const { service, typed } = makeService();
    const remove = jest.fn();
    N.addNotificationResponseReceivedListener.mockReturnValue({ remove });
    const appRemove = jest.fn();
    let cb: (s: string) => void = () => {};
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (s: string) => void) => {
      cb = fn;
      return { remove: appRemove };
    }) as never);
    const unsubscribe = registerNotificationResponses(typed, jest.fn());
    cb('background');
    expect(service.refresh).not.toHaveBeenCalled();
    cb('active');
    expect(service.refresh).toHaveBeenCalledTimes(1);
    unsubscribe();
    expect(remove).toHaveBeenCalled();
    expect(appRemove).toHaveBeenCalled();
  });

  it('on foreground runs beforeRefresh (alarm action drain) to completion before refreshing', async () => {
    const { service, typed } = makeService();
    const order: string[] = [];
    let finish: () => void = () => {};
    const beforeRefresh = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          order.push('drain:start');
          finish = () => {
            order.push('drain:end');
            resolve();
          };
        }),
    );
    service.refresh.mockImplementation(async () => void order.push('refresh'));
    let cb: (s: string) => void = () => {};
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (s: string) => void) => {
      cb = fn;
      return { remove: jest.fn() };
    }) as never);
    registerNotificationResponses(typed, jest.fn(), beforeRefresh);
    cb('active');
    await new Promise((r) => setImmediate(r));
    expect(service.refresh).not.toHaveBeenCalled();
    finish();
    await new Promise((r) => setImmediate(r));
    expect(order).toEqual(['drain:start', 'drain:end', 'refresh']);
  });

  it('retries a launch response whose action failed, then applies it once', async () => {
    const { service, typed } = makeService();
    N.getLastNotificationResponse.mockReturnValue(response('done'));
    service.markDone.mockRejectedValueOnce(new Error('db'));
    const flush = () => new Promise((r) => setImmediate(r));
    registerNotificationResponses(typed, jest.fn())();
    await flush();
    registerNotificationResponses(typed, jest.fn())();
    await flush();
    registerNotificationResponses(typed, jest.fn())();
    await flush();
    expect(service.markDone).toHaveBeenCalledTimes(2);
  });
});
