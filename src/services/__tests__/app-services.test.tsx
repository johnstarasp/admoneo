import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';

import { migrate } from '@/data/db/migrations';
import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';

import { AppServicesProvider, useServices } from '../app-services';
import { drainAlarmActions, registerAlarmActions } from '../alarm-actions';
import { occurrenceStillPending, openFromAlarm, recentlyOpenedFromAlarm, type AlarmOpenTarget } from '../alarm-open';
import { analytics } from '../analytics';
import { createAuthService } from '../auth/auth-service';
import { registerNotificationResponses } from '../notification-responses';
import { SyncEngine } from '../sync/sync-engine';
import { deleteAccountSafely, startSyncLifecycle } from '../sync/sync-lifecycle';
import { ReminderService } from '../reminder-service';
import { getAppService } from '../service-registry';
import { telemetry } from '../telemetry';

const mockPush = jest.fn();
const mockSetParams = jest.fn();
const mockDismissTo = jest.fn();
let mockPathname = '/';
jest.mock('expo-router', () => ({
  router: {
    push: (...a: unknown[]) => mockPush(...a),
    setParams: (...a: unknown[]) => mockSetParams(...a),
    dismissTo: (...a: unknown[]) => mockDismissTo(...a),
  },
  usePathname: () => mockPathname,
}));

// Faithful model of expo-sqlite's SQLiteProvider (hooks.tsx): the suspense variant caches one module-level
// promise keyed on its props and chains a new key onto the previous (possibly rejected) promise; the
// non-suspense variant opens afresh on every mount and throws its error during render.
jest.mock('expo-sqlite', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const db = {};
  let instance: { onInit: unknown; promise: Promise<object> } | null = null;
  const open = async (onInit?: (d: object) => Promise<void>) => {
    await onInit?.(db);
    return db;
  };
  function Suspense_({ onInit, children }: { onInit?: (d: object) => Promise<void>; children: React.ReactNode }) {
    if (!instance || instance.onInit !== onInit) {
      const prev: Promise<object> | null = instance?.promise ?? null;
      instance = { onInit, promise: prev ? prev.then(() => open(onInit)) : open(onInit) };
    }
    React.use(instance.promise);
    return children;
  }
  function Plain({ onInit, children }: { onInit?: (d: object) => Promise<void>; children: React.ReactNode }) {
    const [state, setState] = React.useState<{ ready: boolean; error: Error | null }>({ ready: false, error: null });
    React.useEffect(() => {
      open(onInit).then(
        () => setState({ ready: true, error: null }),
        (e: Error) => setState({ ready: false, error: e }),
      );
    }, [onInit]);
    if (state.error) throw state.error;
    return state.ready ? children : null;
  }
  return {
    SQLiteProvider: (p: { useSuspense?: boolean; onInit?: (d: object) => Promise<void>; children: React.ReactNode }) =>
      React.createElement(p.useSuspense ? Suspense_ : Plain, p),
    useSQLiteContext: () => db,
    mockResetCache: () => {
      instance = null;
    },
  };
});
jest.mock('@/data/db/migrations', () => ({ DB_NAME: 'test.db', migrate: jest.fn(() => Promise.resolve()) }));
jest.mock('../notification-scheduler', () => ({
  createNotificationScheduler: () => ({ isAlarmSupported: () => true, presentedOccurrenceIds: jest.fn(), apply: jest.fn() }),
}));
jest.mock('../notification-responses', () => ({ registerNotificationResponses: jest.fn() }));
jest.mock('../composite-scheduler', () => ({
  createCompositeScheduler: jest.fn((notifications: object) => ({ composite: true, notifications })),
}));
jest.mock('../alarm-actions', () => ({
  drainAlarmActions: jest.fn(() => Promise.resolve(0)),
  registerAlarmActions: jest.fn(),
}));
jest.mock('../alarm-open', () => ({
  openFromAlarm: jest.fn(() => Promise.resolve(null)),
  occurrenceStillPending: jest.fn(() => Promise.resolve(true)),
  alarmOpenNavigation: jest.requireActual<typeof import('../alarm-open')>('../alarm-open').alarmOpenNavigation,
  recentlyOpenedFromAlarm: jest.fn(() => false),
}));
jest.mock('../reminder-service', () => ({
  ReminderService: jest.fn().mockImplementation(() => ({ refresh: jest.fn(() => Promise.resolve()) })),
}));
jest.mock('../auth/auth-service', () => ({
  createAuthService: jest.fn(() => ({ uid: () => null, subscribe: jest.fn(), current: () => null })),
}));
jest.mock('../sync/firestore-remote-store', () => ({ createFirestoreRemoteStore: jest.fn(() => ({ remote: true })) }));
jest.mock('../sync/sync-engine', () => ({ SyncEngine: jest.fn().mockImplementation(() => ({ engine: true })) }));
jest.mock('../sync/sync-lifecycle', () => ({
  startSyncLifecycle: jest.fn(() => jest.fn()),
  deleteAccountSafely: jest.fn(() => Promise.resolve('deleted')),
}));
jest.mock('../telemetry', () => ({ telemetry: { captureException: jest.fn() } }));

const mockRegister = jest.mocked(registerNotificationResponses);
const MockService = jest.mocked(ReminderService);
const mockDrain = jest.mocked(drainAlarmActions);
const mockRegisterAlarms = jest.mocked(registerAlarmActions);
const mockOpenFromAlarm = jest.mocked(openFromAlarm);

let mockServices: ReturnType<typeof useServices> | null = null;
function Probe() {
  const services = useServices();
  useEffect(() => {
    mockServices = services;
  }, [services]);
  return <Text>child</Text>;
}

function tree(onReady?: () => void) {
  return (
    <ThemeProvider>
      <AppServicesProvider onReady={onReady}>
        <Probe />
      </AppServicesProvider>
    </ThemeProvider>
  );
}

describe('AppServicesProvider', () => {
  const unsubscribe = jest.fn();
  const unsubscribeAlarms = jest.fn();
  beforeAll(() => initI18n('en'));
  beforeEach(() => {
    jest.clearAllMocks();
    jest.requireMock<{ mockResetCache: () => void }>('expo-sqlite').mockResetCache();
    mockRegister.mockReturnValue(unsubscribe);
    mockRegisterAlarms.mockReturnValue(unsubscribeAlarms);
    mockDrain.mockResolvedValue(0);
    mockPathname = '/';
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('exposes auth, sync and a safe deleteAccount', async () => {
    await render(tree());
    const engine = jest.mocked(SyncEngine).mock.results[0].value;
    expect(mockServices?.auth).toBe(jest.mocked(createAuthService).mock.results[0].value);
    expect(mockServices?.sync).toBe(engine);
    await expect(mockServices?.deleteAccount()).resolves.toBe('deleted');
    expect(deleteAccountSafely).toHaveBeenCalledWith({
      auth: mockServices?.auth,
      engine,
      remote: { remote: true },
    });
  });

  it('reports a failed sync run as the sync_failed analytics event', async () => {
    const event = jest.spyOn(analytics, 'event').mockImplementation(() => undefined);
    await render(tree());
    jest.mocked(SyncEngine).mock.calls[0][0].onFailed?.();
    expect(event).toHaveBeenCalledWith('sync_failed');
  });

  it('starts the sync lifecycle only after the first drain and refresh, and stops it on unmount', async () => {
    let finish: (n: number) => void = () => {};
    mockDrain.mockImplementationOnce(() => new Promise((r) => (finish = r)));
    const view = await render(tree());
    expect(startSyncLifecycle).not.toHaveBeenCalled();
    await act(async () => finish(0));
    expect(startSyncLifecycle).toHaveBeenCalledTimes(1);
    const stop = jest.mocked(startSyncLifecycle).mock.results[0].value as jest.Mock;
    await view.unmount();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('does not start sync when unmounted before the first refresh finishes', async () => {
    let finish: (n: number) => void = () => {};
    mockDrain.mockImplementationOnce(() => new Promise((r) => (finish = r)));
    const view = await render(tree());
    await view.unmount();
    await act(async () => finish(0));
    expect(startSyncLifecycle).not.toHaveBeenCalled();
  });

  it('signals sync on a resume from the background (after the drain), not on other activations', async () => {
    await render(tree());
    await act(async () => undefined);
    const appState = jest.mocked(startSyncLifecycle).mock.calls[0][0].appState;
    const onResume = jest.fn();
    appState.onResume(onResume);
    const beforeRefresh = mockRegister.mock.calls[0][2];
    await act(async () => void (await beforeRefresh?.({ resumed: false })));
    expect(onResume).not.toHaveBeenCalled();
    await act(async () => void (await beforeRefresh?.({ resumed: true })));
    expect(onResume).toHaveBeenCalledTimes(1);
  });

  it('constructs the service once across re-renders', async () => {
    const view = await render(tree());
    await view.rerender(tree());
    await view.rerender(tree());
    expect(MockService).toHaveBeenCalledTimes(1);
    expect(mockRegister).toHaveBeenCalledTimes(1);
  });

  it('unsubscribes notification responses on unmount', async () => {
    const view = await render(tree());
    expect(unsubscribe).not.toHaveBeenCalled();
    await view.unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('schedules through the composite (alarms + notifications)', async () => {
    await render(tree());
    expect(MockService.mock.calls[0][0].scheduler).toMatchObject({ composite: true });
  });

  it('drains native alarm actions before the first refresh (apply) on start', async () => {
    let finish: (n: number) => void = () => {};
    mockDrain.mockImplementationOnce(() => new Promise((r) => (finish = r)));
    await render(tree());
    const service = MockService.mock.results[0].value as { refresh: jest.Mock };
    expect(mockDrain).toHaveBeenCalledWith(service);
    expect(service.refresh).not.toHaveBeenCalled();
    await act(async () => finish(1));
    expect(service.refresh).toHaveBeenCalledTimes(1);
  });

  it('drains alarm actions on foreground (before refresh) and on live action events; unsubscribes on unmount', async () => {
    const view = await render(tree());
    const service = MockService.mock.results[0].value;
    expect(mockRegisterAlarms).toHaveBeenCalledWith(service);
    const beforeRefresh = mockRegister.mock.calls[0][2];
    mockDrain.mockClear();
    await beforeRefresh?.({ resumed: false });
    expect(mockDrain).toHaveBeenCalledWith(service);
    await view.unmount();
    expect(unsubscribeAlarms).toHaveBeenCalledTimes(1);
  });

  it('publishes the service for background tasks while mounted, and clears it on unmount', async () => {
    const view = await render(tree());
    expect(getAppService()).toBe(MockService.mock.results[0].value);
    await view.unmount();
    expect(getAppService()).toBeNull();
  });

  it('opens the reminder route when a notification is tapped', async () => {
    await render(tree());
    const onOpen = mockRegister.mock.calls[0][1];
    onOpen('abc');
    expect(mockPush).toHaveBeenCalledWith('/reminder/abc');
  });

  it('does not stack a notification open on an alarm open of the same reminder that just happened', async () => {
    jest.mocked(recentlyOpenedFromAlarm).mockReturnValueOnce(true);
    await render(tree());
    mockRegister.mock.calls[0][1]('abc');
    expect(mockPush).not.toHaveBeenCalled();
  });

  const target: AlarmOpenTarget = { reminderId: 'r1', occurrenceId: 'r1@100', key: 'k' };
  const focusHref = { pathname: '/reminder/[id]', params: { id: 'r1', focus: 'done', occurrence: 'r1@100' } };

  it('after the drain, opens the alarm reminder on cold start and on a resume from background only', async () => {
    const order: string[] = [];
    mockDrain.mockImplementation(async () => {
      order.push('drain');
      return 0;
    });
    mockOpenFromAlarm.mockImplementation(async (navigate) => {
      order.push('open');
      navigate(target);
      return null;
    });
    await render(tree());
    expect(order).toEqual(['drain', 'open']);
    expect(mockPush).toHaveBeenCalledWith(focusHref);
    const beforeRefresh = mockRegister.mock.calls[0][2];
    await beforeRefresh?.({ resumed: false }); // inactive → active blip: drain only
    expect(order).toEqual(['drain', 'open', 'drain']);
    await beforeRefresh?.({ resumed: true });
    expect(order).toEqual(['drain', 'open', 'drain', 'drain', 'open']);
  });

  it('checks the occurrence is still pending with the service', async () => {
    await render(tree());
    const isPending = mockOpenFromAlarm.mock.calls[0][1];
    await isPending(target);
    expect(occurrenceStillPending).toHaveBeenCalledWith(MockService.mock.results[0].value, target);
  });

  it('does not push a second copy of the reminder, nor leave an open edit form', async () => {
    mockOpenFromAlarm.mockImplementation(async (navigate) => {
      navigate(target);
      return null;
    });
    mockPathname = '/reminder/r1';
    const view = await render(tree());
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockSetParams).toHaveBeenCalledWith({ focus: 'done', occurrence: 'r1@100' });
    mockPathname = '/reminder/r1/edit';
    await view.rerender(tree());
    await mockRegister.mock.calls[0][2]?.({ resumed: true });
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockDismissTo).not.toHaveBeenCalled(); // mid-edit: the form stays open
    expect(mockSetParams).toHaveBeenCalledTimes(1);
  });

  it('shows a fallback on DB failure, reports it, signals ready, and retry remounts', async () => {
    const onReady = jest.fn();
    const failure = new Error('migrate failed');
    jest.mocked(migrate).mockRejectedValueOnce(failure);
    await render(tree(onReady));

    expect(await screen.findByText(en.errors.generic.title)).toBeTruthy();
    expect(telemetry.captureException).toHaveBeenCalledWith(failure, expect.any(Object));
    expect(onReady).toHaveBeenCalled();

    await act(async () => {
      fireEvent.press(screen.getByText(en.errors.generic.retry));
    });
    expect(await screen.findByText('child')).toBeTruthy();
    expect(migrate).toHaveBeenCalledTimes(2);
  });
});
