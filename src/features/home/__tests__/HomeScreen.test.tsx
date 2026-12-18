import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import Storage from 'expo-sqlite/kv-store';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ILLUSTRATION_SIZE_TIGHT } from '@/components/illustrations/constants';
import { getHeaderMarkRect, NO_RECT, setHeaderMarkRect } from '@/components/launch/launch-store';
import { getSettings, updateSettings } from '@/data/settings';
import type { HomeItem } from '@/domain/home';
import type { Note } from '@/domain/notes';
import { getUndo, undoCurrent } from '@/features/shared/selection/undo-store';
import { initI18n } from '@/i18n';
import { pressPromptButton, shownPrompt } from '@test/support/prompts';
import en from '@/i18n/locales/en.json';
import { space, ThemeProvider } from '@/theme';
import { loggedEvents } from '@test/support/analytics-guard';
import { makeNote, makeOccurrence, makeReminder } from '@test/support/fixtures';

import { HomeScreenContainer as HomeScreen } from '../HomeScreenContainer';

const mockLoad = jest.fn<Promise<HomeItem[]>, []>();
const mockMarkDone = jest.fn((_id: string) => Promise.resolve());
const mockSnapshot = { reminders: [], occurrences: [] };
const mockBulk = {
  markDoneMany: jest.fn(async (_ids: readonly string[]) => mockSnapshot),
  snoozeMany: jest.fn(async (_ids: readonly string[]) => mockSnapshot),
  restore: jest.fn(async () => undefined),
  deleteReminders: jest.fn(async (_ids: readonly string[]) => undefined),
};
const mockCountCreated = jest.fn(() => Promise.resolve(0));
const mockListNotes = jest.fn<Promise<Note[]>, []>(() => Promise.resolve([]));
const mockServices = {
  service: {
    loadHomeItems: () => mockLoad(),
    markDone: (id: string) => mockMarkDone(id),
    countCreated: () => mockCountCreated(),
    ...mockBulk,
  },
  scheduler: {},
  notes: { listNotes: () => mockListNotes(), listCategories: () => Promise.resolve([]) },
  auth: { current: () => null, subscribe: () => () => undefined },
};
jest.mock('@/services/app-services', () => ({ useServices: () => mockServices }));
const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useFocusEffect: jest.fn(),
  router: { push: (href: unknown) => mockPush(href), navigate: (href: unknown) => mockNavigate(href) },
}));
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: ({ children }: { children?: React.ReactNode }) => <View>{children}</View>,
    SwipeDirection: { LEFT: 'left', RIGHT: 'right' },
  };
});

// Counts row renders; otherwise the real row.
const mockRowRenders: { title: string; props: Record<string, unknown> }[] = [];
jest.mock('../components/ReminderRowContainer', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const actual = jest.requireActual<typeof import('../components/ReminderRowContainer')>('../components/ReminderRowContainer');
  const Inner = actual.ReminderRowContainer as unknown as React.ComponentType<Record<string, unknown>>;
  return {
    ReminderRowContainer: React.memo(function CountingRow(props: Record<string, unknown>) {
      mockRowRenders.push({ title: (props.item as HomeItem).reminder.title, props });
      return React.createElement(Inner, props);
    }),
  };
});

// The default test window has fontScale 2 (large text); a test may set the default text size instead.
let mockFontScale: number | null = null;
let mockWindowHeight: number | null = null;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => {
  const actual = jest.requireActual('react-native/Libraries/Utilities/useWindowDimensions').default;
  return {
    __esModule: true,
    default: () => {
      const dims = actual();
      const scaled = mockFontScale === null ? dims : { ...dims, fontScale: mockFontScale };
      return mockWindowHeight === null ? scaled : { ...scaled, height: mockWindowHeight };
    },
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

async function renderHome(top = 0) {
  await render(
    <SafeAreaProvider initialMetrics={{ ...metrics, insets: { ...metrics.insets, top } }}>
      <ThemeProvider preference="light">
        <HomeScreen />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('HomeScreen', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => {
    Storage.clear();
    updateSettings({});
    mockCountCreated.mockResolvedValue(0);
    mockListNotes.mockResolvedValue([]);
    mockFontScale = null;
    mockPush.mockClear();
  });

  it('shows the next-up card and the remaining items under their day', async () => {
    const now = Date.now();
    mockLoad.mockResolvedValue([item('a', 'Pick up package', now + HOUR), item('b', 'Gym bag', now + 30 * HOUR)]);
    await renderHome();
    expect(await screen.findByText('Pick up package')).toBeTruthy();
    expect(screen.getByText(en.actions.done)).toBeTruthy();
    expect(screen.getByText('Gym bag')).toBeTruthy();
    expect(screen.queryByText(en.home.emptyTitle)).toBeNull();
  });

  it('shows the brand mark beside the title, hidden from screen readers', async () => {
    mockLoad.mockResolvedValue([]);
    await renderHome();
    expect(await screen.findByText(en.home.emptyTitle)).toBeTruthy();
    expect(screen.queryByTestId('header-brand-mark')).toBeNull(); // hidden from accessibility queries
    const mark = screen.getByTestId('header-brand-mark', { includeHiddenElements: true });
    expect(mark.props.accessibilityElementsHidden).toBe(true);
    expect(mark.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  it('covers the status bar area with a solid backdrop so scrolled rows never show through', async () => {
    mockLoad.mockResolvedValue([]);
    await renderHome(47);
    expect(await screen.findByText(en.home.emptyTitle)).toBeTruthy();
    const style = StyleSheet.flatten(screen.getByTestId('status-bar-backdrop').props.style);
    expect(style).toMatchObject({ position: 'absolute', top: 0, height: 47 });
    expect(style.backgroundColor).toBeTruthy();
  });

  it('clears the launch landing target when Home unmounts', async () => {
    mockLoad.mockResolvedValue([]);
    await renderHome();
    expect(await screen.findByText(en.home.emptyTitle)).toBeTruthy();
    setHeaderMarkRect({ x: 16, y: 60, width: 28, height: 28 });
    await screen.unmount();
    expect(getHeaderMarkRect()).toEqual(NO_RECT);
  });

  it('shows the friendly empty state when there is nothing', async () => {
    mockLoad.mockResolvedValue([]);
    await renderHome();
    expect(await screen.findByText(en.home.emptyTitle)).toBeTruthy();
    expect(screen.getByText(en.home.emptyAction)).toBeTruthy();
  });

  it('rows do not re-render on the minute tick; they get isOverdue, not the clock', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 3, 12, 0, 30).getTime() });
    try {
      const now = Date.now();
      mockLoad.mockResolvedValue([
        item('a', 'Next', now + HOUR),
        item('b', 'Late', now - HOUR),
        item('c', 'Tomorrow thing', now + 30 * HOUR),
      ]);
      await renderHome();
      await act(async () => {
        await Promise.resolve();
      });
      expect(screen.getByText('Late')).toBeTruthy();
      const late = mockRowRenders.filter((r) => r.title === 'Late').at(-1);
      expect(late?.props).toMatchObject({ isOverdue: true });
      expect(late?.props).not.toHaveProperty('now');
      const before = mockRowRenders.length;
      await act(async () => {
        jest.advanceTimersByTime(3 * 60_000);
      });
      expect(mockRowRenders.length).toBe(before);
    } finally {
      jest.useRealTimers();
    }
  });

  it('an overdue row from an earlier day shows its day, not only a time that reads as later today', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 5, 3, 0).getTime() });
    try {
      const now = Date.now();
      mockLoad.mockResolvedValue([
        item('a', 'Next', now + HOUR),
        item('b', 'Yesterday evening', new Date(2026, 11, 4, 19, 42).getTime()),
        item('c', 'Earlier today', new Date(2026, 11, 5, 2, 30).getTime()),
      ]);
      await renderHome();
      await act(async () => {
        await Promise.resolve();
      });
      const rowProps = (title: string) => mockRowRenders.filter((r) => r.title === title).at(-1)?.props;
      expect(rowProps('Yesterday evening')).toMatchObject({ isOverdue: true, showDay: true });
      expect(rowProps('Earlier today')).toMatchObject({ isOverdue: true, showDay: false });
      expect(screen.getByText(/^Fri, Dec 4 · /)).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('Done on the next-up card logs source hero', async () => {
    mockLoad.mockResolvedValue([item('a', 'Pick up package', Date.now() + HOUR)]);
    await renderHome();
    await screen.findByText('Pick up package');
    await fireEvent.press(screen.getByLabelText(en.actions.done));
    await act(async () => {
      await Promise.resolve();
    });
    expect(loggedEvents()).toContainEqual(['reminder_done', { source: 'hero' }]);
  });

  describe('diagnostics consent card', () => {
    beforeEach(() => mockLoad.mockResolvedValue([]));

    it('asks once while consent is unknown; Yes grants and hides it', async () => {
      await renderHome();
      expect(await screen.findByText(en.consent.title)).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: en.consent.yes }));
      expect(getSettings().diagnosticsConsent).toBe('granted');
      expect(screen.queryByText(en.consent.title)).toBeNull();
    });

    it('No thanks denies and hides it', async () => {
      await renderHome();
      await fireEvent.press(await screen.findByRole('button', { name: en.consent.no }));
      expect(getSettings().diagnosticsConsent).toBe('denied');
      expect(screen.queryByText(en.consent.title)).toBeNull();
    });

    it('large text: All clear starts right under the card, without the illustration, so it is on the first screen', async () => {
      await renderHome();
      await screen.findByText(en.consent.title);
      expect(screen.getByText(en.home.emptyTitle)).toBeTruthy();
      expect(screen.queryByTestId('empty-illustration', { includeHiddenElements: true })).toBeNull();
      expect(StyleSheet.flatten(screen.getByTestId('home-empty-state').props.style).paddingTop).toBe(space.sm);
      // Answered: the card goes and the empty state has its illustration again, starting a little higher than at
      // default text so Add still fits a small phone's first screen.
      await fireEvent.press(screen.getByRole('button', { name: en.consent.no }));
      expect(screen.getByTestId('empty-illustration', { includeHiddenElements: true })).toBeTruthy();
      expect(StyleSheet.flatten(screen.getByTestId('home-empty-state').props.style).paddingTop).toBe(space.lg);
    });

    it('large text on a short screen (iPhone SE): the illustration bigger than the tight size and no description, so Add fits', async () => {
      mockWindowHeight = 667;
      try {
        await renderHome();
        await fireEvent.press(await screen.findByRole('button', { name: en.consent.no }));
        expect(screen.getByText(en.home.emptyTitle)).toBeTruthy();
        expect(screen.getByLabelText(en.a11y.addReminder)).toBeTruthy();
        const illustration = screen.getByTestId('empty-illustration', { includeHiddenElements: true });
        expect(StyleSheet.flatten(illustration.props.style).width).toBeGreaterThan(ILLUSTRATION_SIZE_TIGHT);
        expect(StyleSheet.flatten(screen.getByTestId('home-empty-state').props.style).paddingTop).toBe(space.xs);
        expect(screen.queryByText(en.home.emptyBody)).toBeNull();
      } finally {
        mockWindowHeight = null;
      }
    });

    it('default text: the empty state under the card keeps its illustration and room', async () => {
      mockFontScale = 1;
      await renderHome();
      await screen.findByText(en.consent.title);
      expect(screen.getByTestId('empty-illustration', { includeHiddenElements: true })).toBeTruthy();
      expect(StyleSheet.flatten(screen.getByTestId('home-empty-state').props.style).paddingTop).toBe(space.xl);
    });

    it.each(['granted', 'denied'] as const)('is not shown once the answer is %s', async (consent) => {
      updateSettings({ diagnosticsConsent: consent });
      await renderHome();
      await screen.findByText(en.home.emptyTitle);
      expect(screen.queryByText(en.consent.title)).toBeNull();
    });
  });

  it('has no History or Settings header buttons (they are tabs)', async () => {
    mockLoad.mockResolvedValue([]);
    await renderHome();
    await screen.findByText(en.home.emptyTitle);
    expect(screen.queryByRole('button', { name: 'Open history' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open settings' })).toBeNull();
  });

  describe('sign-in card', () => {
    beforeEach(() => {
      mockLoad.mockResolvedValue([]);
      mockCountCreated.mockResolvedValue(3);
      updateSettings({ diagnosticsConsent: 'denied' });
    });

    it('shows after the third reminder; Sign in switches to the Settings tab without pushing', async () => {
      mockPush.mockClear();
      await renderHome();
      expect(await screen.findByText(en.signInCard.title)).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: en.signInCard.signIn }));
      expect(mockNavigate).toHaveBeenCalledWith('/settings');
      expect(mockPush).not.toHaveBeenCalled();
    });

    it('the close button dismisses it', async () => {
      await renderHome();
      await fireEvent.press(await screen.findByRole('button', { name: en.signInCard.dismiss }));
      expect(screen.queryByText(en.signInCard.title)).toBeNull();
      expect(getSettings().signInNudge.dismissCount).toBe(1);
    });

    it('shows only one pinned note while it shows, and three once dismissed (default text size)', async () => {
      mockFontScale = 1;
      mockListNotes.mockResolvedValue(
        ['a', 'b', 'c', 'd'].map((id, i) => makeNote({ id, title: `Note ${id}`, pinned: true, pinnedPosition: i })),
      );
      await renderHome();
      expect(await screen.findByText(en.signInCard.title)).toBeTruthy();
      await waitFor(() => expect(screen.queryAllByTestId(/^pinned-note-/)).toHaveLength(1));
      await fireEvent.press(screen.getByRole('button', { name: en.signInCard.dismiss }));
      await waitFor(() => expect(screen.queryAllByTestId(/^pinned-note-/)).toHaveLength(3));
    });

    it('is not shown while the consent card is', async () => {
      updateSettings({ diagnosticsConsent: 'unknown' });
      await renderHome();
      expect(await screen.findByText(en.consent.title)).toBeTruthy();
      expect(screen.queryByText(en.signInCard.title)).toBeNull();
    });
  });

  describe('selection', () => {
    const load = async () => {
      const now = Date.now();
      mockLoad.mockResolvedValue([
        item('a', 'Pick up package', now + HOUR),
        item('b', 'Gym bag', now + 2 * HOUR),
        item('c', 'Call mom', now + 3 * HOUR),
      ]);
      await renderHome();
      await screen.findByText('Gym bag');
      return now;
    };
    afterEach(() => {
      undoCurrent();
      jest.useRealTimers();
    });

    it('offers Select only when there are reminders', async () => {
      mockLoad.mockResolvedValue([]);
      await renderHome();
      await screen.findByText(en.home.emptyTitle);
      expect(screen.queryByRole('button', { name: 'Select' })).toBeNull();
    });

    it('long press selects; Next up becomes a row; the add button and Next up card go', async () => {
      await load();
      await fireEvent(screen.getByLabelText(/Gym bag/), 'longPress');
      expect(screen.getByRole('header', { name: '1 selected' })).toBeOnTheScreen();
      expect(screen.getByRole('checkbox', { name: /Pick up package/ })).not.toBeChecked();
      expect(screen.queryByRole('button', { name: 'Add reminder' })).toBeNull();
    });

    it('Done on two calls markDoneMany once with both', async () => {
      const now = await load();
      await fireEvent(screen.getByLabelText(/Gym bag/), 'longPress');
      await fireEvent.press(screen.getByRole('checkbox', { name: /Call mom/ }));
      await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
      await waitFor(() => expect(mockBulk.markDoneMany).toHaveBeenCalledTimes(1));
      expect([...mockBulk.markDoneMany.mock.calls[0][0]].sort()).toEqual([`b@${now + 2 * HOUR}`, `c@${now + 3 * HOUR}`]);
      await waitFor(() => expect(getUndo()?.message).toBe('2 marked done'));
    });

    it('Delete confirms, hides the rows, then deletes the reminders when the Undo bar goes', async () => {
      jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
      await load();
      await fireEvent(screen.getByLabelText(/Gym bag/), 'longPress');
      await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
      expect(shownPrompt()?.title).toBe('Delete 1 reminder?');
      await pressPromptButton('Delete');
      expect(screen.queryByText('Gym bag')).toBeNull();
      expect(mockBulk.deleteReminders).not.toHaveBeenCalled();
      await act(async () => jest.advanceTimersByTime(5000));
      expect(mockBulk.deleteReminders).toHaveBeenCalledWith(['b']);
    });
  });
});
