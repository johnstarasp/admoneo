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

  it('useHiddenIds returns the entry ids, then none after Undo', async () => {
    const { result } = await renderHook(() => useHiddenIds());
    expect(result.current.has('u1')).toBe(false);
    await act(async () => showUndo(entry(['u1', 'u2'])));
    expect(result.current.has('u1') && result.current.has('u2')).toBe(true);
    await act(async () => undoCurrent());
    expect(result.current.has('u1') || result.current.has('u2')).toBe(false);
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

describe('undo store: committing', () => {
  afterEach(() => undoCurrent());

  it('keeps deleted ids hidden while the commit runs and after it, so rows never flash back', async () => {
    let finishCommit: () => void = () => undefined;
    const e = { message: 'm', hiddenIds: new Set(['x']), undo: jest.fn(), commit: jest.fn(() => new Promise<void>((r) => (finishCommit = r))) };
    const { result } = await renderHook(() => useHiddenIds());
    await act(async () => showUndo(e));
    await act(async () => commitCurrent());
    expect(result.current.has('x')).toBe(true);
    await act(async () => finishCommit());
    expect(result.current.has('x')).toBe(true);
  });

  it('shows the rows again when the commit fails', async () => {
    jest.spyOn(telemetry, 'captureException').mockImplementation(() => undefined);
    const e = { message: 'm', hiddenIds: new Set(['y']), undo: jest.fn(), commit: jest.fn(() => Promise.reject(new Error('boom'))) };
    const { result } = await renderHook(() => useHiddenIds());
    await act(async () => showUndo(e));
    await act(async () => commitCurrent());
    expect(result.current.has('y')).toBe(false);
  });
});
