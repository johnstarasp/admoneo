import { act, renderHook, waitFor } from '@testing-library/react-native';

import type { HomeItem } from '@/domain/home';
import { initI18n } from '@/i18n';
import { telemetry } from '@/services/telemetry';
import { loggedEvents } from '@test/support/analytics-guard';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';

import { notifyChanged } from '@/data/changes';
import { showUndo, undoCurrent } from '@/features/shared/selection/undo-store';

import { useHistoryViewModel } from '../use-history-view-model';

const NOW = new Date(2026, 11, 3, 12, 0).getTime();
const at = (d: number, h: number) => new Date(2026, 11, d, h, 0).getTime();

const mockService = { loadHistoryItems: jest.fn<Promise<HomeItem[]>, []>() };
jest.mock('@/services/app-services', () => ({
  useServices: () => ({ service: mockService, scheduler: {} }),
}));

function item(id: string, title: string, scheduledAt: number, status: 'done' | 'missed' | 'skipped'): HomeItem {
  return {
    reminder: makeReminder({ id, title, schedule: { type: 'once', dueAt: scheduledAt } }),
    occurrence: makeOccurrence({
      id: `${id}@${scheduledAt}`,
      reminderId: id,
      scheduledAt,
      fireAt: scheduledAt,
      status,
      completedAt: status === 'done' ? scheduledAt : null,
    }),
  };
}

describe('useHistoryViewModel', () => {
  beforeAll(() => initI18n('en'));

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
    jest.clearAllMocks();
    mockService.loadHistoryItems.mockResolvedValue([
      item('a', 'Water', at(3, 9), 'done'),
      item('b', 'Pills', at(2, 9), 'missed'),
      item('c', 'Gym', at(2, 18), 'skipped'),
      item('d', 'Καφές', at(1, 9), 'done'),
    ]);
  });

  afterEach(() => jest.useRealTimers());

  it('groups by day, newest first, labelled Today / Yesterday / date', async () => {
    const { result } = await renderHook(() => useHistoryViewModel());
    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    expect(result.current.days.map((d) => d.label)).toEqual(['Today', 'Yesterday', 'Tue, Dec 1']);
    expect(result.current.days.map((d) => d.items.map((i) => i.reminder.id))).toEqual([['a'], ['c', 'b'], ['d']]);
    expect(result.current.filter).toBe('all');
  });

  it('rows hidden by a pending delete are left out of the days', async () => {
    const { result } = await renderHook(() => useHistoryViewModel());
    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    const hidden = result.current.days[1].items.map((i) => i.occurrence.id);
    await act(async () => showUndo({ message: 'm', hiddenIds: new Set(hidden), undo: jest.fn(), commit: jest.fn() }));
    expect(result.current.days.map((d) => d.label)).toEqual(['Today', 'Tue, Dec 1']);
    await act(async () => undoCurrent());
    expect(result.current.days).toHaveLength(3);
  });

  it('lists an entry finished moments ago, between two ticks of the minute clock', async () => {
    const { result } = await renderHook(() => useHistoryViewModel());
    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    await act(async () => jest.advanceTimersByTime(20_000));
    const justDone = item('j', 'Just done', at(3, 18), 'done');
    justDone.occurrence.completedAt = NOW + 15_000;
    mockService.loadHistoryItems.mockResolvedValue([justDone]);
    await act(async () => notifyChanged());
    await waitFor(() => expect(result.current.days.flatMap((d) => d.items.map((i) => i.reminder.id))).toEqual(['j']));
  });

  it('wires the filter', async () => {
    const { result } = await renderHook(() => useHistoryViewModel());
    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    await act(async () => result.current.setFilter('missed'));
    expect(result.current.days.flatMap((d) => d.items.map((i) => i.reminder.id))).toEqual(['b']);
    await act(async () => result.current.setFilter('done'));
    expect(result.current.days.flatMap((d) => d.items.map((i) => i.reminder.id))).toEqual(['a', 'd']);
  });

  it('wires the search query, folding Greek final sigma', async () => {
    const { result } = await renderHook(() => useHistoryViewModel());
    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    await act(async () => result.current.setQuery('pill'));
    expect(result.current.query).toBe('pill');
    expect(result.current.days.flatMap((d) => d.items.map((i) => i.reminder.id))).toEqual(['b']);
    await act(async () => result.current.setQuery('καφεσ'));
    expect(result.current.days.flatMap((d) => d.items.map((i) => i.reminder.id))).toEqual(['d']);
  });

  it('is not empty before the first load resolves, and empty after', async () => {
    let resolve: (v: HomeItem[]) => void = () => undefined;
    mockService.loadHistoryItems.mockReturnValue(new Promise<HomeItem[]>((r) => (resolve = r)));
    const { result } = await renderHook(() => useHistoryViewModel());
    expect(result.current.isLoaded).toBe(false);
    expect(result.current.isEmpty).toBe(false);
    await act(async () => resolve([]));
    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    expect(result.current.isEmpty).toBe(true);
    expect(result.current.days).toEqual([]);
  });

  it('a failed first load is treated as loaded (empty state, not a blank screen) and reported', async () => {
    const spy = jest.spyOn(telemetry, 'captureException').mockImplementation(() => undefined);
    mockService.loadHistoryItems.mockRejectedValue(new Error('db'));
    const { result } = await renderHook(() => useHistoryViewModel());
    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    expect(result.current.isEmpty).toBe(true);
    expect(spy).toHaveBeenCalledWith(expect.any(Error), { op: 'liveQuery.load' });
    spy.mockRestore();
  });

  describe('analytics', () => {
    async function loaded() {
      const hook = await renderHook(() => useHistoryViewModel());
      await waitFor(() => expect(hook.result.current.isLoaded).toBe(true));
      return hook;
    }
    const type = async (setQuery: (q: string) => void, q: string, ms = 0) => {
      await act(async () => setQuery(q));
      await act(async () => {
        jest.advanceTimersByTime(ms);
      });
    };

    it('logs one history_search per completed search (1 s idle), with buckets and no text', async () => {
      const { result } = await loaded();
      for (const q of ['w', 'wa', 'wat', 'wate']) await type(result.current.setQuery, q, 300);
      expect(loggedEvents()).toEqual([]);
      await type(result.current.setQuery, 'wate', 1000);
      expect(loggedEvents()).toEqual([
        ['history_search', { query_length_bucket: '4-10', result_count_bucket: '1-5' }],
      ]);
      await type(result.current.setQuery, 'wate', 5000); // unchanged: no second search
      await act(async () => result.current.submitSearch());
      expect(loggedEvents()).toHaveLength(1);
    });

    it('a submitted search logs at once, and the idle timer does not log it again', async () => {
      const { result } = await loaded();
      await type(result.current.setQuery, 'zz');
      await act(async () => result.current.submitSearch());
      await type(result.current.setQuery, 'zz', 2000);
      expect(loggedEvents()).toEqual([['history_search', { query_length_bucket: '1-3', result_count_bucket: '0' }]]);
    });

    it('ignores blank queries, and counts the same search again after clearing', async () => {
      const { result } = await loaded();
      await type(result.current.setQuery, '   ', 2000);
      await act(async () => result.current.submitSearch());
      expect(loggedEvents()).toEqual([]);
      await type(result.current.setQuery, 'a very long query', 1000);
      await type(result.current.setQuery, '', 1000);
      await type(result.current.setQuery, 'a very long query', 1000);
      expect(loggedEvents()).toEqual([
        ['history_search', { query_length_bucket: '11+', result_count_bucket: '0' }],
        ['history_search', { query_length_bucket: '11+', result_count_bucket: '0' }],
      ]);
    });

    it('logs filter changes, not re-selecting the same filter', async () => {
      const { result } = await loaded();
      await act(async () => result.current.setFilter('done'));
      await act(async () => result.current.setFilter('done'));
      await act(async () => result.current.setFilter('all'));
      expect(loggedEvents()).toEqual([
        ['history_filter', { filter: 'done' }],
        ['history_filter', { filter: 'all' }],
      ]);
    });
  });
});
