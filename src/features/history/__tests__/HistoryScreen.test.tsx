import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { HomeItem } from '@/domain/home';
import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';

import { HistoryScreen } from '../HistoryScreen';

const mockLoad = jest.fn<Promise<HomeItem[]>, []>();
const mockServices = { service: { loadHistoryItems: () => mockLoad() }, scheduler: {} };
jest.mock('@/services/app-services', () => ({ useServices: () => mockServices }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, Stack: { Screen: () => null } }));

const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const NOW = Date.now();

const missed: HomeItem = {
  reminder: makeReminder({ id: 'p', title: 'Pills' }),
  occurrence: makeOccurrence({
    id: 'p@1',
    reminderId: 'p',
    scheduledAt: NOW,
    fireAt: NOW,
    status: 'missed',
    snoozeCount: 2,
  }),
};

async function renderScreen() {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference="light">
        <HistoryScreen />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('HistoryScreen', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => jest.clearAllMocks());

  it('renders a row with outcome and snooze count, and opens the reminder', async () => {
    mockLoad.mockResolvedValue([missed]);
    await renderScreen();
    expect(await screen.findByText('Today')).toBeOnTheScreen();
    expect(screen.getByText('Missed · snoozed 2×')).toBeOnTheScreen();
    fireEvent.press(screen.getByText('Pills'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/reminder/[id]', params: { id: 'p' } });
  });

  it('shows the all-filter empty state', async () => {
    mockLoad.mockResolvedValue([]);
    await renderScreen();
    expect(await screen.findByText('Nothing here yet')).toBeOnTheScreen();
  });

  it.each([
    ['Done', 'No completed reminders'],
    ['Missed', 'No missed reminders'],
  ])('shows the %s-filter empty state', async (label, title) => {
    mockLoad.mockResolvedValue([]);
    await renderScreen();
    await screen.findByLabelText(label);
    fireEvent.press(screen.getByLabelText(label));
    expect(await screen.findByText(title)).toBeOnTheScreen();
  });
});
