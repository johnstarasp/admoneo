import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';

import {
  commitCurrent,
  getUndo,
  showUndo,
  undoCurrent,
  useHiddenIds,
} from '@/features/shared/selection/undo-store';
import { telemetry } from '@/services/telemetry';

// The store registers its AppState listener once, at import (AppState.addEventListener is a jest mock here).
const appStateListener = (jest.mocked(AppState.addEventListener).mock.calls.find(([type]) => type === 'change') ?? [])[1] as
  | ((s: string) => void)
  | undefined;

const entry = (ids: string[] = ['a']) => ({ message: 'm', hiddenIds: new Set(ids), undo: jest.fn(), commit: jest.fn() });

describe('undo store', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    undoCurrent();
    jest.useRealTimers();
  });

  it('commits after 5000 ms', () => {
    const e = entry();
    showUndo(e);
    jest.advanceTimersByTime(4999);
    expect(e.commit).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(e.commit).toHaveBeenCalledTimes(1);
    expect(getUndo()).toBeNull();
  });

  it('undoCurrent runs undo and never commit', () => {
    const e = entry();
    showUndo(e);
    undoCurrent();
    jest.advanceTimersByTime(10_000);
    expect(e.undo).toHaveBeenCalledTimes(1);
    expect(e.commit).not.toHaveBeenCalled();
    expect(getUndo()).toBeNull();
  });

  it('a second showUndo commits the first', () => {
    const first = entry();
    const second = entry(['b']);
    showUndo(first);
    showUndo(second);
    expect(first.commit).toHaveBeenCalledTimes(1);
    expect(getUndo()).toBe(second);
    jest.advanceTimersByTime(5000);
    expect(first.commit).toHaveBeenCalledTimes(1);
    expect(second.commit).toHaveBeenCalledTimes(1);
  });

  it('the app going to the background commits', () => {
    const e = entry();
    showUndo(e);
    expect(appStateListener).toBeDefined();
    appStateListener?.('background');
    expect(e.commit).toHaveBeenCalledTimes(1);
    expect(getUndo()).toBeNull();
  });

  it('useHiddenIds returns the entry ids, then empty after commit', async () => {
    const { result } = await renderHook(() => useHiddenIds());
    expect(result.current.size).toBe(0);
    await act(async () => showUndo(entry(['x', 'y'])));
    expect([...result.current]).toEqual(['x', 'y']);
    await act(async () => commitCurrent());
    expect(result.current.size).toBe(0);
  });

  it('a commit that throws is reported, not thrown', () => {
    const report = jest.spyOn(telemetry, 'captureException').mockImplementation(() => undefined);
    const e = entry();
    e.commit.mockImplementation(() => {
      throw new Error('boom');
    });
    showUndo(e);
    expect(() => commitCurrent()).not.toThrow();
    expect(report).toHaveBeenCalled();
  });
});
