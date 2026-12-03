import { act, renderHook, waitFor } from '@testing-library/react-native';

import type { HomeItem } from '@/domain/home';
import { initI18n } from '@/i18n';
import { telemetry } from '@/services/telemetry';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';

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
});
