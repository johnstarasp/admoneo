import { act, fireEvent, render, renderHook } from '@testing-library/react-native';
import { StrictMode, type ReactNode } from 'react';

import { ThemeProvider } from '@/theme';

import { resetLaunchStore, setHeaderMarkRect, useHeaderMarkRevealed } from '../launch/launch-store';
import { chooseLaunchExit } from '../launch/choose-launch-exit';
import { LAUNCH_TIMING } from '../launch/constants';
import { LaunchAnimationContainer as LaunchAnimation } from '../LaunchAnimationContainer';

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
    setHeaderMarkRect({ x: 16, y: 60, width: 28, height: 28 });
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

  it('replays after a Strict Mode remount instead of leaving the overlay up', async () => {
    setHeaderMarkRect({ x: 16, y: 60, width: 28, height: 28 });
    const onFinish = jest.fn();
    await render(<StrictMode>{wrap(<LaunchAnimation play onFinish={onFinish} />)}</StrictMode>);
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.total));
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(await markRevealed()).toBe(true);
  });

  it('keeps the safety timeout armed after play starts, and finishes only once', async () => {
    const onFinish = jest.fn();
    await render(wrap(<LaunchAnimation play onFinish={onFinish} />));
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.safety + LAUNCH_TIMING.total));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('is hidden from screen readers', async () => {
    const q = await render(wrap(<LaunchAnimation play={false} onFinish={jest.fn()} />));
    expect(overlay(q).props.accessibilityElementsHidden).toBe(true);
  });
});

describe('chooseLaunchExit', () => {
  const mark = { x: 16, y: 60, width: 28, height: 28 };
  it('glides into the header only on Home with a measured mark', () => {
    expect(chooseLaunchExit(true, mark)).toBe('glide');
    expect(chooseLaunchExit(false, mark)).toBe('fade'); // opened on a reminder (notification / alarm)
    expect(chooseLaunchExit(true, { x: 0, y: 0, width: 0, height: 0 })).toBe('fade'); // not measured
  });
});

describe('LaunchAnimation when not opening on Home', () => {
  const mark = { x: 16, y: 60, width: 28, height: 28 };
  beforeEach(() => {
    jest.useFakeTimers();
    mockReduceMotion = false;
    resetLaunchStore();
    setHeaderMarkRect(mark);
  });
  afterEach(() => jest.useRealTimers());

  it('rises, then quietly fades and finishes early', async () => {
    const onFinish = jest.fn();
    const q = await render(wrap(<LaunchAnimation play onHome={false} onFinish={onFinish} />));
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.exitAt));
    expect(overlay(q).props.pointerEvents).toBe('none');
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.fade - 1));
    expect(onFinish).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('decides by the route at hand-off time, not at mount', async () => {
    const onFinish = jest.fn();
    const q = await render(wrap(<LaunchAnimation play onHome onFinish={onFinish} />));
    await q.rerender(wrap(<LaunchAnimation play onHome={false} onFinish={onFinish} />));
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.exitAt + LAUNCH_TIMING.fade));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('glides (and finishes later) when on Home with a measured mark', async () => {
    const onFinish = jest.fn();
    await render(wrap(<LaunchAnimation play onHome onFinish={onFinish} />));
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.exitAt + LAUNCH_TIMING.fade));
    expect(onFinish).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.total));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});

describe('LaunchAnimation: the poke', () => {
  beforeEach(() => {
    mockReduceMotion = false;
    resetLaunchStore();
  });

  it('draws the big paw, the ring, the name and the opening Home over the splash', async () => {
    const q = await render(wrap(<LaunchAnimation play onFinish={jest.fn()} />));
    const hidden = { includeHiddenElements: true };
    expect(q.getByTestId('launch-paw', hidden)).toBeTruthy();
    expect(q.getByTestId('launch-ring', hidden)).toBeTruthy();
    expect(q.getByTestId('launch-reveal', hidden)).toBeTruthy();
    expect(q.getByTestId('launch-name', hidden)).toBeTruthy();
    expect(q.getAllByText(/^[Pawke]$/, hidden).map((n) => n.props.children).join('')).toBe('Pawke');
  });
});
