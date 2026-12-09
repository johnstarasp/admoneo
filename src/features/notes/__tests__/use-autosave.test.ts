import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { useAutosave } from '../use-autosave';

// AppState listeners, to fire 'background' by hand. Never restored: addEventListener is already a jest mock.
const appStateListeners: ((s: string) => void)[] = [];
jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, cb) => {
  appStateListeners.push(cb as (s: string) => void);
  return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
});

type Draft = { title: string; body: string };

const setup = async (initial: Draft | null = { title: '', body: '' }) => {
  const save = jest.fn<Promise<void>, [Draft]>(() => Promise.resolve());
  const hook = await renderHook(({ value }: { value: Draft | null }) => useAutosave(value, save, 500), {
    initialProps: { value: initial },
  });
  return { save, ...hook };
};

describe('useAutosave', () => {
  beforeEach(() => {
    appStateListeners.length = 0;
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  });
  afterEach(() => jest.useRealTimers());

  it('saves once, 500 ms after the last of several rapid changes, with the last value', async () => {
    const { save, rerender } = await setup();
    for (const title of ['a', 'ab', 'abc', 'abcd', 'abcde']) {
      await rerender({ value: { title, body: '' } });
      await act(async () => jest.advanceTimersByTime(100));
    }
    expect(save).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(500));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ title: 'abcde', body: '' });
  });

  it('does not save the value it starts with (nor the first loaded one)', async () => {
    const { save, rerender } = await setup(null);
    await rerender({ value: { title: 'Stored', body: 'x' } });
    await act(async () => jest.advanceTimersByTime(1000));
    expect(save).not.toHaveBeenCalled();
  });

  it('flush() before 500 ms saves at once, and no second save follows', async () => {
    const { save, rerender, result } = await setup();
    await rerender({ value: { title: 'Milk', body: '' } });
    await act(async () => jest.advanceTimersByTime(200));
    await act(() => result.current.flush());
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ title: 'Milk', body: '' });
    await act(async () => jest.advanceTimersByTime(1000));
    expect(save).toHaveBeenCalledTimes(1);
    // Nothing pending: a second flush saves nothing.
    await act(() => result.current.flush());
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('flushes when the app goes to the background', async () => {
    const { save, rerender } = await setup();
    await rerender({ value: { title: 'Eggs', body: '' } });
    expect(appStateListeners.length).toBeGreaterThan(0);
    await act(async () => appStateListeners.forEach((l) => l('background')));
    expect(save).toHaveBeenCalledWith({ title: 'Eggs', body: '' });
  });

  it('flushes when the app becomes inactive (iOS app switcher)', async () => {
    const { save, rerender } = await setup();
    await rerender({ value: { title: 'Jam', body: '' } });
    await act(async () => appStateListeners.forEach((l) => l('inactive')));
    expect(save).toHaveBeenCalledWith({ title: 'Jam', body: '' });
  });

  it('flushes a pending change on unmount', async () => {
    const { save, rerender, unmount } = await setup();
    await rerender({ value: { title: 'Bread', body: '' } });
    await act(async () => unmount());
    expect(save).toHaveBeenCalledWith({ title: 'Bread', body: '' });
  });

  it('retries a failed save on the next flush, and flush reports the failure', async () => {
    const { save, rerender, result } = await setup();
    save.mockRejectedValueOnce(new Error('disk full'));
    await rerender({ value: { title: 'Milk', body: '' } });
    let error: unknown = null;
    await act(async () => {
      await result.current.flush().catch((e: unknown) => {
        error = e;
      });
    });
    expect(error).toEqual(new Error('disk full'));
    await act(() => result.current.flush());
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith({ title: 'Milk', body: '' });
  });

  it('retries a failed timer save on the next flush', async () => {
    const { save, rerender, result } = await setup();
    save.mockRejectedValueOnce(new Error('disk full'));
    await rerender({ value: { title: 'Milk', body: '' } });
    await act(async () => jest.advanceTimersByTime(500));
    expect(save).toHaveBeenCalledTimes(1);
    await act(() => result.current.flush());
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('flush waits for a save in flight, and retries it if it fails', async () => {
    const { save, rerender, result } = await setup();
    let fail: (e: Error) => void = () => undefined;
    save.mockImplementationOnce(() => new Promise<void>((_resolve, reject) => (fail = reject)));
    await rerender({ value: { title: 'Milk', body: '' } });
    await act(async () => jest.advanceTimersByTime(500)); // the timer's save is now in flight
    let flushed = false;
    let flushing: Promise<void> = Promise.resolve();
    await act(async () => {
      flushing = result.current.flush().then(() => {
        flushed = true;
      });
    });
    expect(flushed).toBe(false);
    await act(async () => {
      fail(new Error('disk full'));
      await flushing;
    });
    expect(flushed).toBe(true);
    expect(save).toHaveBeenCalledTimes(2);
  });
  it('markSaved takes a value as already stored: it is not saved again', async () => {
    const { save, rerender, result } = await setup();
    await rerender({ value: { title: 'a', body: '' } });
    const stored = { title: 'b', body: '' };
    await act(async () => result.current.markSaved(stored));
    await rerender({ value: stored });
    await act(async () => jest.advanceTimersByTime(1000));
    expect(save).not.toHaveBeenCalled();
    await act(() => result.current.flush());
    expect(save).not.toHaveBeenCalled();
  });
});
