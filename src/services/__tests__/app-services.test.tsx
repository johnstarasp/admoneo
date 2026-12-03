import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';

import { AppServicesProvider, useServices } from '../app-services';
import { registerNotificationResponses } from '../notification-responses';
import { ReminderService } from '../reminder-service';
import { telemetry } from '../telemetry';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));

let mockInitError: Error | null = null;
jest.mock('expo-sqlite', () => {
  const db = {};
  return {
    SQLiteProvider: ({ children }: { children: React.ReactNode }) => {
      if (mockInitError) throw mockInitError;
      return children;
    },
    useSQLiteContext: () => db,
  };
});
jest.mock('../notification-scheduler', () => ({
  createNotificationScheduler: () => ({ isAlarmSupported: () => true, apply: jest.fn() }),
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
    mockInitError = null;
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

  it('opens the reminder route when a notification is tapped', async () => {
    await render(tree());
    const onOpen = mockRegister.mock.calls[0][1];
    onOpen('abc');
    expect(mockPush).toHaveBeenCalledWith('/reminder/abc');
  });

  it('shows a fallback on DB failure, reports it, signals ready, and retry remounts', async () => {
    const onReady = jest.fn();
    mockInitError = new Error('migrate failed');
    await render(tree(onReady));

    expect(await screen.findByText(en.errors.generic.title)).toBeTruthy();
    expect(telemetry.captureException).toHaveBeenCalledWith(mockInitError, expect.any(Object));
    expect(onReady).toHaveBeenCalled();

    mockInitError = null;
    await act(async () => {
      fireEvent.press(screen.getByText(en.errors.generic.retry));
    });
    expect(await screen.findByText('child')).toBeTruthy();
  });
});
