import { act, fireEvent, render, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { ThemeProvider } from '@/theme';

import { resetLaunchStore, useHeaderMarkRevealed } from '../launch/launch-store';
import { LAUNCH_TIMING, LaunchAnimation } from '../LaunchAnimation';

let mockReduceMotion = false;
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual<object>('react-native-reanimated/mock'),
  useReducedMotion: () => mockReduceMotion,
}));

const wrap = (children: ReactNode) => <ThemeProvider preference="light">{children}</ThemeProvider>;
type Query = { getByTestId: (id: string, o: object) => { props: Record<string, unknown> } };
const overlay = (q: Query) => q.getByTestId('launch-animation', { includeHiddenElements: true });
const markRevealed = async () => (await renderHook(() => useHeaderMarkRevealed())).result.current;

describe('LaunchAnimation', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockReduceMotion = false;
    resetLaunchStore();
  });
  afterEach(() => jest.useRealTimers());

  it('waits for play, then hands off to the header mark and finishes once', async () => {
    const onFinish = jest.fn();
    const q = await render(wrap(<LaunchAnimation play={false} onFinish={onFinish} />));
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.total));
    expect(onFinish).not.toHaveBeenCalled();

    await q.rerender(wrap(<LaunchAnimation play onFinish={onFinish} />));
    expect(overlay(q).props.pointerEvents).toBe('auto');
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.exitAt));
    expect(overlay(q).props.pointerEvents).toBe('none');
    expect(await markRevealed()).toBe(false);

    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.landAt - LAUNCH_TIMING.exitAt));
    expect(await markRevealed()).toBe(true);
    expect(onFinish).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.total - LAUNCH_TIMING.landAt));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('tap skips with a short fade and shows the header mark at once', async () => {
    const onFinish = jest.fn();
    const q = await render(wrap(<LaunchAnimation play onFinish={onFinish} />));
    await act(async () => fireEvent(overlay(q) as never, 'touchEnd'));
    expect(overlay(q).props.pointerEvents).toBe('none');
    expect(await markRevealed()).toBe(true);
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.skipFade));
    expect(onFinish).toHaveBeenCalledTimes(1);
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.safety));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('with Reduce Motion, only crossfades for 200 ms with the header mark present, never blocking touches', async () => {
    mockReduceMotion = true;
    const onFinish = jest.fn();
    const q = await render(wrap(<LaunchAnimation play onFinish={onFinish} />));
    expect(overlay(q).props.pointerEvents).toBe('none');
    expect(await markRevealed()).toBe(true);
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.reducedFade - 1));
    expect(onFinish).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('releases the screen on its own if play never starts', async () => {
    const onFinish = jest.fn();
    const q = await render(wrap(<LaunchAnimation play={false} onFinish={onFinish} />));
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.safety - 1));
    expect(onFinish).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1));
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(overlay(q).props.pointerEvents).toBe('none');
    expect(await markRevealed()).toBe(true);
  });

  it('does not fire the safety timeout once play has started', async () => {
    const onFinish = jest.fn();
    const q = await render(wrap(<LaunchAnimation play={false} onFinish={onFinish} />));
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.safety - 100));
    await q.rerender(wrap(<LaunchAnimation play onFinish={onFinish} />));
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.total));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('is hidden from screen readers', async () => {
    const q = await render(wrap(<LaunchAnimation play={false} onFinish={jest.fn()} />));
    expect(overlay(q).props.accessibilityElementsHidden).toBe(true);
  });
});
