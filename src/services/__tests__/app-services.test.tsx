import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { migrate } from '@/data/db/migrations';
import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';

import { AppServicesProvider, useServices } from '../app-services';
import { registerNotificationResponses } from '../notification-responses';
import { ReminderService } from '../reminder-service';
import { getAppService } from '../service-registry';
import { telemetry } from '../telemetry';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));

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
jest.mock('../reminder-service', () => ({
  ReminderService: jest.fn().mockImplementation(() => ({ refresh: jest.fn(() => Promise.resolve()) })),
}));
jest.mock('../telemetry', () => ({ telemetry: { captureException: jest.fn() } }));

const mockRegister = jest.mocked(registerNotificationResponses);
const MockService = jest.mocked(ReminderService);

function Probe() {
  useServices();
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
  beforeAll(() => initI18n('en'));
  beforeEach(() => {
    jest.clearAllMocks();
    jest.requireMock<{ mockResetCache: () => void }>('expo-sqlite').mockResetCache();
    mockRegister.mockReturnValue(unsubscribe);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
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
