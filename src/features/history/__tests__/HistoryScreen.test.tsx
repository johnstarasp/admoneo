import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Keyboard, Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { HomeItem } from '@/domain/home';
import { initI18n } from '@/i18n';
import { getColors, ThemeProvider, type ThemePreference } from '@/theme';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';

import { HistoryScreenContainer as HistoryScreen } from '../HistoryScreenContainer';

const mockLoad = jest.fn<Promise<HomeItem[]>, []>();
const mockServices = { service: { loadHistoryItems: () => mockLoad() }, scheduler: {} };
jest.mock('@/services/app-services', () => ({ useServices: () => mockServices }));
type ScreenOptions = {
  headerSearchBarOptions?: {
    placeholder?: string;
    barTintColor?: string;
    textColor?: string;
    tintColor?: string;
    ref?: { current: { blur: () => void } | null };
    onSearchButtonPress?: () => void;
  };
};
let mockScreenOptions: ScreenOptions | undefined;
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  router: { push: jest.fn() },
  Stack: {
    Screen: ({ options }: { options: ScreenOptions }) => {
      mockScreenOptions = options;
      return null;
    },
  },
}));
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));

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

async function renderScreen(preference: ThemePreference = 'light') {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference={preference}>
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

  it('a skipped occurrence (skipped ahead of its time) shows under All as Skipped, not under Done or Missed', async () => {
    const skipped: HomeItem = {
      reminder: makeReminder({ id: 's', title: 'Gym' }),
      occurrence: makeOccurrence({
        id: 's@1', reminderId: 's', scheduledAt: NOW + 86_400_000, fireAt: NOW + 86_400_000,
        status: 'skipped', completedAt: NOW - 60_000,
      }),
    };
    mockLoad.mockResolvedValue([skipped]);
    await renderScreen();
    expect(await screen.findByText('Skipped')).toBeOnTheScreen();
    expect(screen.getByText('Gym')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Done'));
    expect(await screen.findByText('No completed reminders')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Missed'));
    expect(await screen.findByText('No missed reminders')).toBeOnTheScreen();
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

  it('shortens the search placeholder when the text is enlarged, so it never truncates', async () => {
    mockLoad.mockResolvedValue([]);
    await renderScreen();
    expect(mockScreenOptions?.headerSearchBarOptions?.placeholder).toBe('Search reminders');
    mockFontScale = 1.5;
    try {
      await renderScreen();
      expect(mockScreenOptions?.headerSearchBarOptions?.placeholder).toBe('Search');
    } finally {
      mockFontScale = 1;
    }
  });

  it('iOS: Search blurs the native search bar so the keyboard closes', async () => {
    mockLoad.mockResolvedValue([]);
    await renderScreen();
    const blur = jest.fn();
    const bar = mockScreenOptions?.headerSearchBarOptions;
    expect(bar?.ref).toBeDefined();
    bar!.ref!.current = { blur };
    bar!.onSearchButtonPress?.();
    expect(blur).toHaveBeenCalledTimes(1);
  });

  it('iOS dark: the native search bar sits on a solid theme field, so its placeholder and magnifier stay readable', async () => {
    mockLoad.mockResolvedValue([]);
    await renderScreen('dark');
    const dark = getColors('dark', { platform: 'ios', highContrast: false });
    expect(mockScreenOptions?.headerSearchBarOptions).toMatchObject({
      barTintColor: dark.searchField,
      textColor: dark.text,
      tintColor: dark.tint,
    });
  });

  it('Android dark: the search field uses the bright search placeholder on the search field colour', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    try {
      mockLoad.mockResolvedValue([]);
      await renderScreen('dark');
      const dark = getColors('dark', { platform: 'android', highContrast: false });
      const search = screen.getByLabelText('Search reminders');
      expect(search.props.placeholderTextColor).toBe(dark.searchPlaceholder);
      expect(search).toHaveStyle({ backgroundColor: dark.searchField });
    } finally {
      jest.restoreAllMocks();
    }
  });

  it('Android: the search field shows a Search key that closes the keyboard', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    try {
      mockLoad.mockResolvedValue([]);
      await renderScreen();
      const search = screen.getByLabelText('Search reminders');
      expect(search.props.returnKeyType).toBe('search');
      expect(search.props.submitBehavior).toBe('blurAndSubmit');
      fireEvent(search, 'submitEditing');
      expect(dismiss).toHaveBeenCalled();
    } finally {
      jest.restoreAllMocks();
    }
  });
});
