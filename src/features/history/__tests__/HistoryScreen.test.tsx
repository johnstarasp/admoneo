import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Keyboard, Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { HomeItem } from '@/domain/home';
import { getUndo, undoCurrent } from '@/features/shared/selection/undo-store';
import { initI18n } from '@/i18n';
import { pressPromptButton, shownPrompt } from '@test/support/prompts';
import { getColors, ThemeProvider, type ThemePreference } from '@/theme';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';

import { HistoryScreenContainer as HistoryScreen } from '../HistoryScreenContainer';

const mockLoad = jest.fn<Promise<HomeItem[]>, []>();
const mockSnapshot = { reminders: [], occurrences: [] };
const mockBulk = {
  markDoneMany: jest.fn(async (_ids: readonly string[]) => mockSnapshot),
  restore: jest.fn(async () => undefined),
  deleteHistoryEntries: jest.fn(async (_ids: readonly string[]) => undefined),
};
const mockServices = { service: { loadHistoryItems: () => mockLoad(), ...mockBulk }, scheduler: {} };
jest.mock('@/services/app-services', () => ({ useServices: () => mockServices }));
type ScreenOptions = {
  title?: string;
  headerLeft?: () => React.ReactNode;
  headerRight?: () => React.ReactNode;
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
jest.mock('expo-router', () => {
  const { Fragment, createElement } = jest.requireActual<typeof import('react')>('react');
  return {
    useIsFocused: () => true,
    useFocusEffect: jest.fn(),
    router: { push: jest.fn() },
    Stack: {
      // Draws the header buttons in place, so tests can press them.
      Screen: ({ options }: { options: ScreenOptions }) => {
        mockScreenOptions = options;
        return createElement(Fragment, null, options.headerLeft?.(), options.headerRight?.());
      },
    },
  };
});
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

  describe('selection', () => {
    const done: HomeItem = {
      reminder: makeReminder({ id: 'w', title: 'Water' }),
      occurrence: makeOccurrence({ id: 'w@1', reminderId: 'w', scheduledAt: NOW - 1000, fireAt: NOW - 1000, status: 'done', completedAt: NOW - 1000 }),
    };
    const load = async () => {
      mockLoad.mockResolvedValue([missed, done]);
      await renderScreen();
      await screen.findByText('Pills');
    };
    afterEach(() => undoCurrent());

    it('long press enters selection with that row selected; taps toggle and never open', async () => {
      await load();
      await fireEvent(screen.getByText('Pills'), 'longPress');
      expect(mockScreenOptions?.title).toBe('1 selected');
      expect(screen.getByRole('checkbox', { name: /Pills/ })).toBeChecked();
      await fireEvent.press(screen.getByText('Water'));
      expect(mockScreenOptions?.title).toBe('2 selected');
      expect(router.push).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByText('Pills'));
      expect(mockScreenOptions?.title).toBe('1 selected');
    });

    it('offers Select only when there are entries', async () => {
      mockLoad.mockResolvedValue([]);
      await renderScreen();
      await screen.findByText('Nothing here yet');
      expect(screen.queryByRole('button', { name: 'Select' })).toBeNull();
    });

    it('Select starts it, Cancel ends it', async () => {
      await load();
      await fireEvent.press(screen.getByRole('button', { name: 'Select' }));
      expect(mockScreenOptions?.title).toBe('0 selected');
      await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
      expect(mockScreenOptions?.title).toBe('History');
      expect(screen.queryByRole('checkbox')).toBeNull();
    });

    it("a day's Select all selects that day's rows", async () => {
      await load();
      await fireEvent.press(screen.getByRole('button', { name: 'Select' }));
      await fireEvent.press(screen.getByRole('button', { name: 'Select all, Today' }));
      expect(mockScreenOptions?.title).toBe('2 selected');
    });

    it('Mark done shows only when a missed entry is selected', async () => {
      await load();
      await fireEvent(screen.getByText('Water'), 'longPress');
      expect(screen.queryByRole('button', { name: 'Mark done' })).toBeNull();
      await fireEvent.press(screen.getByText('Pills'));
      await fireEvent.press(screen.getByRole('button', { name: 'Mark done' }));
      await waitFor(() => expect(mockBulk.markDoneMany).toHaveBeenCalledWith(['p@1']));
      expect(await screen.findByText('1 marked done')).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
      await waitFor(() => expect(mockBulk.restore).toHaveBeenCalledWith(mockSnapshot));
    });

    it('a failed Mark done is reported, not thrown, and shows no Undo bar', async () => {
      const { telemetry } = jest.requireActual<typeof import('@/services/telemetry')>('@/services/telemetry');
      const report = jest.spyOn(telemetry, 'captureException').mockImplementation(() => undefined);
      mockBulk.markDoneMany.mockRejectedValueOnce(new Error('db busy'));
      await load();
      await fireEvent(screen.getByText('Pills'), 'longPress');
      await fireEvent.press(screen.getByRole('button', { name: 'Mark done' }));
      await waitFor(() => expect(report).toHaveBeenCalled());
      expect(getUndo()).toBeNull();
    });

    it('Delete confirms, hides the rows, and Undo brings them back without deleting', async () => {
      await load();
      await fireEvent(screen.getByText('Pills'), 'longPress');
      await fireEvent.press(screen.getByText('Water'));
      await fireEvent.press(screen.getByRole('button', { name: 'Delete from History' }));
      expect(shownPrompt()?.title).toBe('Delete 2 entries from History?');
      await pressPromptButton('Delete');
      expect(screen.queryByText('Pills')).toBeNull();
      expect(screen.queryByText('Water')).toBeNull();
      expect(getUndo()?.message).toBe('2 deleted');
      await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
      expect(await screen.findByText('Pills')).toBeOnTheScreen();
      expect(mockBulk.deleteHistoryEntries).not.toHaveBeenCalled();
    });

    it('a confirmed delete commits when the Undo bar goes', async () => {
      await load();
      await fireEvent(screen.getByText('Pills'), 'longPress');
      await fireEvent.press(screen.getByRole('button', { name: 'Delete from History' }));
      await pressPromptButton('Delete');
      await act(async () => getUndo()?.commit());
      expect(mockBulk.deleteHistoryEntries).toHaveBeenCalledWith(['p@1']);
    });
  });
});
