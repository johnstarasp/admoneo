import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { changeLanguage } from 'i18next';
import { AccessibilityInfo } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { router } from 'expo-router';

import type { Note } from '@/domain/notes';
import type { Occurrence, Reminder } from '@/domain/types';
import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';
import { makeNote, makeOccurrence, makeReminder } from '@test/support/fixtures';
import { shownPrompt } from '@test/support/prompts';

import { setCountdownState } from '@/services/widgets/countdown-store';

import { ReminderDetailScreenContainer as ReminderDetailScreen } from '../ReminderDetailScreenContainer';

const NOW = new Date(2026, 11, 3, 12, 0).getTime();
const DAY = 86_400_000;

const mockService = {
  get: jest.fn<Promise<Reminder | null>, [string]>(),
  loadReminderOccurrences: jest.fn<Promise<Occurrence[]>, [string]>(),
  markDone: jest.fn<Promise<void>, [string]>(() => Promise.resolve()),
  skip: jest.fn<Promise<void>, [string]>(() => Promise.resolve()),
  stopRepeating: jest.fn<Promise<void>, [string]>(() => Promise.resolve()),
  deleteReminder: jest.fn<Promise<void>, [string]>(() => Promise.resolve()),
};
const mockNotes = { getNote: jest.fn<Promise<Note | null>, [string]>(() => Promise.resolve(null)) };
const mockCountdown = {
  supported: true,
  start: jest.fn<Promise<boolean>, [string]>(() => Promise.resolve(true)),
  stop: jest.fn<Promise<void>, []>(() => Promise.resolve()),
};
jest.mock('@/services/app-services', () => ({
  useServices: () => ({ service: mockService, notes: mockNotes, scheduler: {}, countdown: mockCountdown }),
}));
jest.mock('@/i18n/use-locale', () => ({ useLocale: () => ({ lang: 'en', uses24h: true }) }));
jest.mock('@/features/shared/haptics', () => ({ haptics: { success: jest.fn(), light: jest.fn() } }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true, replace: jest.fn() } }));

const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const repeat = makeReminder({
  id: 'r1',
  title: 'Water plants',
  note: 'Balcony too',
  schedule: { type: 'repeat', rule: { kind: 'daily', time: { hour: 9, minute: 0 } }, startsAt: NOW - 9 * DAY },
});

function occ(day: number, partial: Partial<Occurrence>): Occurrence {
  const at = new Date(2026, 11, 3 + day, 9, 0).getTime();
  return makeOccurrence({ id: `r1@${at}`, reminderId: 'r1', scheduledAt: at, fireAt: at, ...partial });
}

const PENDING_ID = `r1@${new Date(2026, 11, 3, 9, 0).getTime()}`;

async function renderDetail(focusOccurrenceId?: string, fromNoteId?: string) {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference="light">
        <ReminderDetailScreen reminderId="r1" focusOccurrenceId={focusOccurrenceId} fromNoteId={fromNoteId} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('ReminderDetailScreen', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => {
    jest.clearAllMocks();
    setCountdownState({ current: null, dismissedKey: null });
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
    mockService.get.mockResolvedValue(repeat);
    mockNotes.getNote.mockResolvedValue(null);
    mockService.loadReminderOccurrences.mockResolvedValue([
      occ(-2, { status: 'done', completedAt: new Date(2026, 11, 1, 18, 12).getTime(), snoozeCount: 2 }),
      occ(-1, { status: 'missed' }),
      occ(0, { status: 'pending' }),
    ]);
  });
  afterEach(() => jest.useRealTimers());

  it('shows details, history outcomes with snooze counts, and repeat actions', async () => {
    await renderDetail();
    expect(await screen.findByText('Water plants')).toBeOnTheScreen();
    expect(screen.getByText('Balcony too')).toBeOnTheScreen();
    expect(screen.getByText('Every day · 09:00')).toBeOnTheScreen();
    // A no-break space keeps the check mark with its word when the line wraps (large text).
    expect(screen.getByText('✓\u00a0Done at 18:12 · snoozed 2×', { normalizer: (text) => text })).toBeOnTheScreen();
    expect(screen.getByText('Missed')).toBeOnTheScreen();
    expect(screen.getByText('Stop repeating')).toBeOnTheScreen();
  });

  describe('Countdown on Lock Screen', () => {
    beforeEach(() => {
      mockService.loadReminderOccurrences.mockResolvedValue([occ(1, { status: 'pending' })]);
    });

    it('is offered for a reminder still ahead and starts its countdown', async () => {
      await renderDetail();
      fireEvent.press(await screen.findByLabelText('Countdown on Lock Screen'));
      expect(mockCountdown.start).toHaveBeenCalledWith('r1');
    });

    it('says so in the app’s own dialog when iOS refuses (Live Activities off)', async () => {
      mockCountdown.start.mockResolvedValueOnce(false);
      await renderDetail();
      const action = await screen.findByLabelText('Countdown on Lock Screen');
      await act(async () => {
        fireEvent.press(action);
      });
      expect(shownPrompt()).toMatchObject({ title: 'Couldn’t start the countdown' });
    });

    it('reads "Stop countdown" while it runs, and stops it', async () => {
      setCountdownState({
        current: { activityId: 'a1', origin: 'manual', reminderId: 'r1', occurrenceId: 'o', title: 't', fireAt: NOW + DAY },
      });
      await renderDetail();
      fireEvent.press(await screen.findByLabelText('Stop countdown'));
      expect(mockCountdown.stop).toHaveBeenCalled();
      expect(mockCountdown.start).not.toHaveBeenCalled();
    });

    it('is not offered when the pending occurrence is already past due', async () => {
      mockService.loadReminderOccurrences.mockResolvedValue([occ(0, { status: 'pending' })]);
      await renderDetail();
      expect(await screen.findByText('Water plants')).toBeOnTheScreen();
      expect(screen.queryByLabelText('Countdown on Lock Screen')).toBeNull();
    });
  });

  it('Done marks the pending occurrence done', async () => {
    await renderDetail();
    fireEvent.press(await screen.findByLabelText('Done'));
    expect(mockService.markDone).toHaveBeenCalledWith(expect.stringMatching(/^r1@/));
  });

  it('focus=done (opened from the alarm): Done is highlighted first, focused, and marks done', async () => {
    const a11yFocus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => undefined);
    await renderDetail(PENDING_ID);
    expect(await screen.findByLabelText('From your alarm')).toBeOnTheScreen();
    expect(screen.queryByText('Up next')).toBeNull(); // the pending occurrence moved up, one Done only
    const done = screen.getByLabelText('Done');
    expect(done.props.accessibilityHint).toBe('Marks this reminder done and silences its alarm.');
    await act(async () => {
      fireEvent(screen.getByTestId('detail-focus-done'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 120, width: 400, height: 140 } },
      });
    });
    expect(a11yFocus).toHaveBeenCalledWith(expect.anything(), 'focus');
    fireEvent.press(done);
    expect(mockService.markDone).toHaveBeenCalledWith(expect.stringMatching(/^r1@/));
    a11yFocus.mockRestore();
  });

  it('the alarm occurrence is already done (next one pending): normal detail, no card', async () => {
    await renderDetail('r1@1');
    expect(await screen.findByLabelText('Up next')).toBeOnTheScreen();
    expect(screen.queryByText('From your alarm')).toBeNull();
  });

  it('without focus=done, the pending occurrence stays under Up next', async () => {
    await renderDetail();
    expect(await screen.findByLabelText('Up next')).toBeOnTheScreen();
    expect(screen.queryByText('From your alarm')).toBeNull();
  });

  it('Stop repeating asks first, naming the next one that stays; Cancel changes nothing', async () => {
    await renderDetail();
    await fireEvent.press(await screen.findByText('Stop repeating'));
    expect(mockService.stopRepeating).not.toHaveBeenCalled();
    const { title, message, buttons } = shownPrompt()!;
    expect(title).toBe('Stop repeating?');
    expect(message).toBe('The next one (Thu, Dec 3, 09:00) stays. No more after that.');
    expect(buttons.map((b) => [b.text, b.style])).toEqual([
      ['Cancel', 'cancel'],
      ['Stop repeating', 'destructive'],
    ]);
    buttons[0].onPress?.();
    expect(mockService.stopRepeating).not.toHaveBeenCalled();
    buttons[1].onPress?.();
    expect(mockService.stopRepeating).toHaveBeenCalledWith('r1');
  });

  it('Stop repeating prompt in Greek', async () => {
    await act(async () => {
      await changeLanguage('el');
    });
    try {
      await renderDetail();
      await fireEvent.press(await screen.findByText('Διακοπή επανάληψης'));
      const { title, message, buttons } = shownPrompt()!;
      expect(title).toBe('Διακοπή επανάληψης;');
      expect(message).toMatch(/^Η επόμενη \(.+, 09:00\) μένει\. Καμία άλλη μετά από αυτή\.$/);
      expect(buttons.map((b) => b.text)).toEqual(['Ακύρωση', 'Διακοπή επανάληψης']);
    } finally {
      await act(async () => {
        await changeLanguage('en');
      });
    }
  });

  it('a one-time reminder (repeat stopped, next one kept) has no Stop button', async () => {
    const dueAt = new Date(2026, 11, 3, 9, 0).getTime();
    mockService.get.mockResolvedValue({ ...repeat, schedule: { type: 'once', dueAt } });
    await renderDetail();
    expect(await screen.findByLabelText('Up next')).toBeOnTheScreen();
    expect(screen.queryByText('Stop repeating')).toBeNull();
  });

  it('shows the stopped state without a Stop button', async () => {
    mockService.get.mockResolvedValue({ ...repeat, status: 'stopped' });
    await renderDetail();
    expect(await screen.findByText('Stopped')).toBeOnTheScreen();
    expect(screen.queryByText('Stop repeating')).toBeNull();
  });

  it('shows a not-found state with a back button for an unknown id', async () => {
    mockService.get.mockResolvedValue(null);
    await renderDetail();
    expect(await screen.findByText('Reminder not found')).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText('Go back'));
    expect(jest.requireMock<{ router: { back: jest.Mock } }>('expo-router').router.back).toHaveBeenCalled();
  });

  it('shows "From note" for a reminder made from a note, and opens that note', async () => {
    mockService.get.mockResolvedValue({ ...repeat, noteId: 'n1' });
    mockNotes.getNote.mockResolvedValue(makeNote({ id: 'n1', title: 'Groceries' }));
    await renderDetail();
    const row = await screen.findByRole('button', { name: 'From note: Groceries' });
    await fireEvent.press(row);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/note/[id]', params: { id: 'n1' } });
    expect(router.back).not.toHaveBeenCalled();
  });

  it('"From note" goes back instead of opening a second editor when the detail was opened from that note', async () => {
    mockService.get.mockResolvedValue({ ...repeat, noteId: 'n1' });
    mockNotes.getNote.mockResolvedValue(makeNote({ id: 'n1', title: 'Groceries' }));
    await renderDetail(undefined, 'n1');
    await fireEvent.press(await screen.findByRole('button', { name: 'From note: Groceries' }));
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('"From note" opens the note when the detail was opened from a different note', async () => {
    mockService.get.mockResolvedValue({ ...repeat, noteId: 'n1' });
    mockNotes.getNote.mockResolvedValue(makeNote({ id: 'n1', title: 'Groceries' }));
    await renderDetail(undefined, 'n2');
    await fireEvent.press(await screen.findByRole('button', { name: 'From note: Groceries' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/note/[id]', params: { id: 'n1' } });
    expect(router.back).not.toHaveBeenCalled();
  });

  it('has no "From note" row without a linked note, or when that note is gone', async () => {
    await renderDetail();
    expect(await screen.findByText('Water plants')).toBeOnTheScreen();
    expect(screen.queryByText(/From note/)).toBeNull();
  });
});
