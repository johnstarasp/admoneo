import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { HomeItem } from '@/domain/home';
import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';

import { HomeScreen } from '../HomeScreen';

const mockLoad = jest.fn<Promise<HomeItem[]>, []>();
const mockServices = { service: { loadHomeItems: () => mockLoad() }, scheduler: {} };
jest.mock('@/services/app-services', () => ({ useServices: () => mockServices }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: ({ children }: { children?: React.ReactNode }) => <View>{children}</View>,
    SwipeDirection: { LEFT: 'left', RIGHT: 'right' },
  };
});

const HOUR = 3_600_000;
const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

function item(id: string, title: string, fireAt: number): HomeItem {
  return {
    reminder: makeReminder({ id, title, schedule: { type: 'once', dueAt: fireAt } }),
    occurrence: makeOccurrence({ id: `${id}@${fireAt}`, reminderId: id, scheduledAt: fireAt, fireAt }),
  };
}

async function renderHome() {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference="light">
        <HomeScreen />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('HomeScreen', () => {
  beforeAll(() => initI18n('en'));

  it('shows the next-up card and the remaining items under their day', async () => {
    const now = Date.now();
    mockLoad.mockResolvedValue([item('a', 'Pick up package', now + HOUR), item('b', 'Gym bag', now + 30 * HOUR)]);
    await renderHome();
    expect(await screen.findByText('Pick up package')).toBeTruthy();
    expect(screen.getByText(en.actions.done)).toBeTruthy();
    expect(screen.getByText('Gym bag')).toBeTruthy();
    expect(screen.queryByText(en.home.emptyTitle)).toBeNull();
  });

  it('shows the friendly empty state when there is nothing', async () => {
    mockLoad.mockResolvedValue([]);
    await renderHome();
    expect(await screen.findByText(en.home.emptyTitle)).toBeTruthy();
    expect(screen.getByText(en.home.emptyAction)).toBeTruthy();
  });
});
