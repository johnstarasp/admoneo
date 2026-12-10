import { act, renderHook } from '@testing-library/react-native';
import { useState } from 'react';
import * as Reanimated from 'react-native-reanimated';

import { COMPLETE_COMMIT_MS } from '@/components/delight/constants';

import { useCompleteWithCheck } from '../use-complete-with-check';

const makeSharedValue = Reanimated.useSharedValue;

type Props = { occId: string; isDone: boolean; onCommit: (source: string) => void };
const renderComplete = (props: Props) =>
  renderHook((p: Props) => useCompleteWithCheck(p), { initialProps: props });

describe('useCompleteWithCheck', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    // Reanimated's mock makes a new shared value each render; the real one is stable.
    jest
      .spyOn(Reanimated, 'useSharedValue')
      .mockImplementation(((init: unknown) => useState(() => makeSharedValue(init))[0]) as never);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('draws the check, then changes the data within ~300 ms', async () => {
    const onCommit = jest.fn();
    const { result } = await renderComplete({ occId: 'a', isDone: false, onCommit });
    await act(async () => result.current.complete('row'));
    expect(result.current.checking).toBe(true);
    expect(onCommit).not.toHaveBeenCalled();
    expect(COMPLETE_COMMIT_MS).toBeLessThanOrEqual(300);
    await act(async () => jest.advanceTimersByTime(COMPLETE_COMMIT_MS));
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith('row');
  });

  it('ignores a second tap while the first completes, and a done row', async () => {
    const onCommit = jest.fn();
    const { result, rerender } = await renderComplete({ occId: 'a', isDone: false, onCommit });
    await act(async () => result.current.complete('row'));
    await act(async () => result.current.complete('swipe'));
    await act(async () => jest.advanceTimersByTime(COMPLETE_COMMIT_MS));
    expect(onCommit).toHaveBeenCalledTimes(1);
    await rerender({ occId: 'a', isDone: true, onCommit });
    await act(async () => result.current.complete('row'));
    await act(async () => jest.advanceTimersByTime(COMPLETE_COMMIT_MS));
    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it('never loses the tap: a row recycled for another occurrence or unmounted completes at once', async () => {
    const first = jest.fn();
    const { result, rerender, unmount } = await renderComplete({ occId: 'a', isDone: false, onCommit: first });
    await act(async () => result.current.complete('row'));
    const second = jest.fn();
    await rerender({ occId: 'b', isDone: false, onCommit: second });
    expect(first).toHaveBeenCalledWith('row');
    expect(second).not.toHaveBeenCalled();
    expect(result.current.checking).toBe(false);

    await act(async () => result.current.complete('swipe'));
    await unmount();
    expect(second).toHaveBeenCalledWith('swipe');
    await act(async () => jest.advanceTimersByTime(COMPLETE_COMMIT_MS));
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('with Reduce Motion changes the data at once and nothing moves', async () => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
    const onCommit = jest.fn();
    const { result } = await renderComplete({ occId: 'a', isDone: false, onCommit });
    await act(async () => result.current.complete('row'));
    expect(onCommit).toHaveBeenCalledWith('row');
    expect(result.current.checking).toBe(false);
  });
});
