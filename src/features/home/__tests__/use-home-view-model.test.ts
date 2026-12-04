import { act, renderHook, waitFor } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';

import { notifyChanged } from '@/data/changes';
import type { HomeItem } from '@/domain/home';
import { initI18n } from '@/i18n';
import { telemetry } from '@/services/telemetry';
import { getSettings, updateSettings } from '@/data/settings';
import { loggedEvents } from '@test/support/analytics-guard';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';

import { useHomeViewModel } from '../use-home-view-model';

const NOW = new Date(2026, 11, 3, 12, 0).getTime(); // Thu 3 Dec 2026, 12:00 local
const HOUR = 3_600_000;

const mockService = {
  loadHomeItems: jest.fn<Promise<HomeItem[]>, []>(),
  markDone: jest.fn<Promise<void>, [string]>(() => Promise.resolve()),
  snooze: jest.fn<Promise<void>, [string]>(() => Promise.resolve()),
  skip: jest.fn<Promise<void>, [string]>(() => Promise.resolve()),
  deleteReminder: jest.fn<Promise<void>, [string]>(() => Promise.resolve()),
  countCreated: jest.fn<Promise<number>, []>(() => Promise.resolve(0)),
};

let mockAccount: { provider: 'apple' | 'google' } | null = null;
const mockAuthListeners = new Set<() => void>();
const mockAuth = {
  current: () => mockAccount,
  subscribe: (l: () => void) => {
    mockAuthListeners.add(l);
    return () => void mockAuthListeners.delete(l);
  },
};

jest.mock('@/services/app-services', () => ({
  useServices: () => ({ service: mockService, scheduler: {}, auth: mockAuth }),
}));

function item(id: string, fireAt: number, partial: Partial<HomeItem['reminder']> = {}): HomeItem {
  return {
    reminder: makeReminder({ id, title: `Reminder ${id}`, schedule: { type: 'once', dueAt: fireAt }, ...partial }),
    occurrence: makeOccurrence({ id: `${id}@${fireAt}`, reminderId: id, scheduledAt: fireAt, fireAt }),
  };
}

describe('useHomeViewModel', () => {
  beforeAll(() => initI18n('en'));

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
    jest.clearAllMocks();
    mockService.countCreated.mockResolvedValue(0);
    mockAccount = null;
    Storage.clear();
    updateSettings({});
  });

  afterEach(() => jest.useRealTimers());

  it('puts the next upcoming item in nextUp and leaves it out of the sections', async () => {
    const soon = item('a', NOW + HOUR);
    const later = item('b', NOW + 2 * HOUR);
    const tomorrow = item('c', NOW + 24 * HOUR);
    mockService.loadHomeItems.mockResolvedValue([later, soon, tomorrow]);

    const { result } = await renderHook(() => useHomeViewModel());

    await waitFor(() => expect(result.current.nextUp).not.toBeNull());
    expect(result.current.nextUp?.occurrence.id).toBe(soon.occurrence.id);
    const ids = result.current.sections.flatMap((s) => s.items.map((i) => i.occurrence.id));
    expect(ids).not.toContain(soon.occurrence.id);
    expect(result.current.sections.map((s) => s.key)).toEqual(['today', 'tomorrow']);
    expect(result.current.isEmpty).toBe(false);
    expect(result.current.subtitle).toBe('Thu, Dec 3 · 2 today');
  });

  it('is empty when there are no items', async () => {
    mockService.loadHomeItems.mockResolvedValue([]);
    const { result } = await renderHook(() => useHomeViewModel());
    await waitFor(() => expect(result.current.isEmpty).toBe(true));
    expect(result.current.nextUp).toBeNull();
    expect(result.current.sections).toEqual([]);
  });

  it('is not empty before the first load finishes (no flash of the empty state)', async () => {
    mockService.loadHomeItems.mockReturnValue(new Promise(() => undefined));
    const { result } = await renderHook(() => useHomeViewModel());
    expect(result.current.isEmpty).toBe(false);
  });

  it('onDone marks the occurrence done through the service', async () => {
    mockService.loadHomeItems.mockResolvedValue([]);
    const { result } = await renderHook(() => useHomeViewModel());
    await act(async () => result.current.onDone('a@1', 'row'));
    expect(mockService.markDone).toHaveBeenCalledWith('a@1');
  });

  it('onSnooze, onSkip and onDeleteReminder call the service', async () => {
    mockService.loadHomeItems.mockResolvedValue([]);
    const { result } = await renderHook(() => useHomeViewModel());
    await act(async () => {
      result.current.onSnooze('a@1', 'swipe');
      result.current.onSkip('a@2');
      result.current.onDeleteReminder(item('a', NOW + HOUR));
    });
    expect(mockService.snooze).toHaveBeenCalledWith('a@1');
    expect(mockService.skip).toHaveBeenCalledWith('a@2');
    expect(mockService.deleteReminder).toHaveBeenCalledWith('a');
  });

  it('onDelete asks skip-or-delete for repeats and confirm for one-time reminders', async () => {
    mockService.loadHomeItems.mockResolvedValue([]);
    const { result } = await renderHook(() => useHomeViewModel());
    const once = item('a', NOW + HOUR);
    const repeat = item('b', NOW + HOUR, {
      schedule: { type: 'repeat', rule: { kind: 'daily', time: { hour: 13, minute: 0 } }, startsAt: 0 },
    });
    expect(result.current.onDelete(repeat)).toBe('askSkipOrDelete');
    expect(result.current.onDelete(once)).toBe('confirmDelete');
    const doneRepeat = { ...repeat, occurrence: { ...repeat.occurrence, status: 'done' as const } };
    expect(result.current.onDelete(doneRepeat)).toBe('confirmDelete');
    expect(mockService.deleteReminder).not.toHaveBeenCalled();
  });

  it('reloads when data changes', async () => {
    mockService.loadHomeItems.mockResolvedValue([]);
    const { result } = await renderHook(() => useHomeViewModel());
    await waitFor(() => expect(result.current.isEmpty).toBe(true));

    mockService.loadHomeItems.mockResolvedValue([item('a', NOW + HOUR)]);
    await act(async () => notifyChanged());
    await waitFor(() => expect(result.current.nextUp?.reminder.id).toBe('a'));
  });

  it('moves a passed nextUp into Today when the minute ticks', async () => {
    mockService.loadHomeItems.mockResolvedValue([item('a', NOW + 30_000)]);
    const { result } = await renderHook(() => useHomeViewModel());
    await waitFor(() => expect(result.current.nextUp?.reminder.id).toBe('a'));

    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    expect(result.current.nextUp).toBeNull();
    expect(result.current.sections[0]?.items[0]?.reminder.id).toBe('a');
  });

  it('a failed first load is treated as loaded (empty state, not a blank screen) and reported', async () => {
    const spy = jest.spyOn(telemetry, 'captureException').mockImplementation(() => undefined);
    mockService.loadHomeItems.mockRejectedValue(new Error('db'));
    const { result } = await renderHook(() => useHomeViewModel());
    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    expect(result.current.isEmpty).toBe(true);
    expect(spy).toHaveBeenCalledWith(expect.any(Error), { op: 'liveQuery.load' });
    spy.mockRestore();
  });

  describe('analytics', () => {
    const repeatItem = () =>
      item('r', NOW + HOUR, {
        schedule: { type: 'repeat', rule: { kind: 'daily', time: { hour: 13, minute: 0 } }, startsAt: 0 },
      });

    it('logs done / snooze with where they came from, after the service succeeds', async () => {
      mockService.loadHomeItems.mockResolvedValue([]);
      const { result } = await renderHook(() => useHomeViewModel());
      await act(async () => {
        result.current.onDone('a@1', 'hero');
        result.current.onDone('a@2', 'swipe');
        result.current.onSnooze('a@3', 'row');
      });
      expect(loggedEvents()).toEqual([
        ['reminder_done', { source: 'hero' }],
        ['reminder_done', { source: 'swipe' }],
        ['reminder_snoozed', { source: 'row' }],
      ]);
    });

    it('logs skip and delete (with the repeat flag), never ids', async () => {
      mockService.loadHomeItems.mockResolvedValue([]);
      const { result } = await renderHook(() => useHomeViewModel());
      await act(async () => {
        result.current.onSkip('r@1');
        result.current.onDeleteReminder(repeatItem());
        result.current.onDeleteReminder(item('a', NOW + HOUR));
      });
      expect(loggedEvents()).toEqual([
        ['occurrence_skipped', undefined],
        ['reminder_deleted', { repeat: 1 }],
        ['reminder_deleted', { repeat: 0 }],
      ]);
    });

    it('logs nothing when the service fails', async () => {
      const spy = jest.spyOn(telemetry, 'captureException').mockImplementation(() => undefined);
      mockService.loadHomeItems.mockResolvedValue([]);
      mockService.markDone.mockRejectedValueOnce(new Error('db'));
      const { result } = await renderHook(() => useHomeViewModel());
      await act(async () => result.current.onDone('a@1', 'row'));
      expect(loggedEvents()).toEqual([]);
      spy.mockRestore();
    });
  });

  describe('diagnostics consent card', () => {
    it('shows only while consent is unknown', async () => {
      mockService.loadHomeItems.mockResolvedValue([]);
      const { result } = await renderHook(() => useHomeViewModel());
      expect(result.current.showConsentCard).toBe(true);
      await act(async () => updateSettings({ diagnosticsConsent: 'denied' }));
      expect(result.current.showConsentCard).toBe(false);
      await act(async () => updateSettings({ diagnosticsConsent: 'granted' }));
      expect(result.current.showConsentCard).toBe(false);
    });

    it('Yes grants consent and the card never shows again', async () => {
      mockService.loadHomeItems.mockResolvedValue([]);
      const { result, unmount } = await renderHook(() => useHomeViewModel());
      await act(async () => result.current.answerConsent(true));
      expect(getSettings().diagnosticsConsent).toBe('granted');
      expect(result.current.showConsentCard).toBe(false);
      expect(loggedEvents()).toEqual([]); // the root layout logs the grant once collection is on
      await unmount();
      const again = await renderHook(() => useHomeViewModel());
      expect(again.result.current.showConsentCard).toBe(false);
    });

    it('No thanks denies consent and hides the card', async () => {
      mockService.loadHomeItems.mockResolvedValue([]);
      const { result } = await renderHook(() => useHomeViewModel());
      await act(async () => result.current.answerConsent(false));
      expect(getSettings().diagnosticsConsent).toBe('denied');
      expect(result.current.showConsentCard).toBe(false);
    });
  });

  describe('sign-in card', () => {
    const DAY = 86_400_000;
    // The consent card wins while consent was never answered: answer it for these tests.
    const answered = () => updateSettings({ diagnosticsConsent: 'denied' });

    it('shows once 3 reminders were ever created, while signed out', async () => {
      answered();
      mockService.loadHomeItems.mockResolvedValue([]);
      mockService.countCreated.mockResolvedValue(2);
      const { result } = await renderHook(() => useHomeViewModel());
      await waitFor(() => expect(mockService.countCreated).toHaveBeenCalled());
      expect(result.current.showSignInCard).toBe(false);
      mockService.countCreated.mockResolvedValue(3);
      await act(async () => notifyChanged());
      await waitFor(() => expect(result.current.showSignInCard).toBe(true));
    });

    it('never shows while signed in', async () => {
      answered();
      mockAccount = { provider: 'google' };
      mockService.loadHomeItems.mockResolvedValue([]);
      mockService.countCreated.mockResolvedValue(5);
      const { result } = await renderHook(() => useHomeViewModel());
      await waitFor(() => expect(mockService.countCreated).toHaveBeenCalled());
      await act(async () => undefined);
      expect(result.current.showSignInCard).toBe(false);
    });

    it('hides when the user signs in', async () => {
      answered();
      mockService.loadHomeItems.mockResolvedValue([]);
      mockService.countCreated.mockResolvedValue(3);
      const { result } = await renderHook(() => useHomeViewModel());
      await waitFor(() => expect(result.current.showSignInCard).toBe(true));
      mockAccount = { provider: 'apple' };
      await act(async () => mockAuthListeners.forEach((l) => l()));
      expect(result.current.showSignInCard).toBe(false);
    });

    it('stays hidden while the consent card shows', async () => {
      mockService.loadHomeItems.mockResolvedValue([]);
      mockService.countCreated.mockResolvedValue(3);
      const { result } = await renderHook(() => useHomeViewModel());
      await waitFor(() => expect(mockService.countCreated).toHaveBeenCalled());
      await act(async () => undefined);
      expect(result.current.showConsentCard).toBe(true);
      expect(result.current.showSignInCard).toBe(false);
      await act(async () => result.current.answerConsent(false));
      expect(result.current.showSignInCard).toBe(true);
    });

    it('dismissing hides it for 7 days, and after the third dismissal for good', async () => {
      answered();
      mockService.loadHomeItems.mockResolvedValue([]);
      mockService.countCreated.mockResolvedValue(3);
      const { result, unmount } = await renderHook(() => useHomeViewModel());
      await waitFor(() => expect(result.current.showSignInCard).toBe(true));

      await act(async () => result.current.dismissSignInCard());
      expect(getSettings().signInNudge).toEqual({ dismissCount: 1, lastDismissedAt: NOW });
      expect(result.current.showSignInCard).toBe(false);
      await unmount();

      for (const [count, at] of [
        [2, NOW + 7 * DAY],
        [3, NOW + 14 * DAY],
      ] as const) {
        jest.setSystemTime(at - DAY); // six days after the last dismissal: still hidden
        const early = await renderHook(() => useHomeViewModel());
        await act(async () => undefined);
        expect(early.result.current.showSignInCard).toBe(false);
        await early.unmount();

        jest.setSystemTime(at);
        const due = await renderHook(() => useHomeViewModel());
        await waitFor(() => expect(due.result.current.showSignInCard).toBe(true));
        await act(async () => due.result.current.dismissSignInCard());
        expect(getSettings().signInNudge).toEqual({ dismissCount: count, lastDismissedAt: at });
        await due.unmount();
      }

      jest.setSystemTime(NOW + 60 * DAY);
      const never = await renderHook(() => useHomeViewModel());
      await act(async () => undefined);
      expect(never.result.current.showSignInCard).toBe(false);
    });
  });
});
