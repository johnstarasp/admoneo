import { act, fireEvent, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { ThemeProvider } from '@/theme';

import { LAUNCH_TIMING, LaunchAnimation } from '../LaunchAnimation';
import { OUTLINE_WIDTH, pathLength, TILE, TILE_OUTLINE, TILE_RADIUS } from '../launch-geometry';

let mockReduceMotion = false;
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual<object>('react-native-reanimated/mock'),
  useReducedMotion: () => mockReduceMotion,
}));

const wrap = (children: ReactNode) => <ThemeProvider preference="light">{children}</ThemeProvider>;
const overlay = (q: Awaited<ReturnType<typeof render>>) =>
  q.getByTestId('launch-animation', { includeHiddenElements: true });

describe('LaunchAnimation', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockReduceMotion = false;
  });
  afterEach(() => jest.useRealTimers());

  it('covers the screen and waits for play before starting', async () => {
    const onFinish = jest.fn();
    const q = await render(wrap(<LaunchAnimation play={false} onFinish={onFinish} />));
    expect(overlay(q)).toBeTruthy();
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.safety - 1));
    expect(onFinish).not.toHaveBeenCalled();
  });

  it('schedules the draw-on milestones in order over about 2.25 s', () => {
    const t = LAUNCH_TIMING;
    const order = [
      t.drawStart,
      t.fillStart,
      t.strokeFadeStart,
      t.earsStart,
      t.badgeStart,
      t.checkStart,
      t.badgeEnd,
      t.fadeStart,
      t.total,
    ];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(t.drawStart).toBe(150);
    expect(t.drawEnd).toBe(1050);
    expect(t.swingStart).toBe(t.badgeEnd);
    expect(t.total).toBe(2250);
  });

  it('calls onFinish once after the full timeline, and stops taking touches while fading', async () => {
    const onFinish = jest.fn();
    const q = await render(wrap(<LaunchAnimation play onFinish={onFinish} />));
    expect(overlay(q).props.pointerEvents).toBe('auto');

    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.fadeStart - 1));
    expect(overlay(q).props.pointerEvents).toBe('auto');
    await act(async () => jest.advanceTimersByTime(1));
    expect(overlay(q).props.pointerEvents).toBe('none');
    expect(onFinish).not.toHaveBeenCalled();

    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.total - LAUNCH_TIMING.fadeStart - 1));
    expect(onFinish).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1));
    expect(onFinish).toHaveBeenCalledTimes(1);
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.safety));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('skips to a 200 ms fade when tapped', async () => {
    const onFinish = jest.fn();
    const q = await render(wrap(<LaunchAnimation play onFinish={onFinish} />));
    await act(async () => jest.advanceTimersByTime(500));
    await act(async () => fireEvent(overlay(q), 'touchEnd'));
    expect(overlay(q).props.pointerEvents).toBe('none');

    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.skipFade - 1));
    expect(onFinish).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1));
    expect(onFinish).toHaveBeenCalledTimes(1);
    // The rest of the timeline was cancelled: no second call.
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.total));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('with Reduce Motion, holds the finished logo 300 ms, fades 200 ms, and never blocks touches', async () => {
    mockReduceMotion = true;
    const onFinish = jest.fn();
    const q = await render(wrap(<LaunchAnimation play onFinish={onFinish} />));
    expect(overlay(q).props.pointerEvents).toBe('none');

    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.reducedHold + LAUNCH_TIMING.reducedFade - 1));
    expect(onFinish).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('releases touches and finishes on its own if play never starts', async () => {
    const onFinish = jest.fn();
    const q = await render(wrap(<LaunchAnimation play={false} onFinish={onFinish} />));
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.safety - 1));
    expect(onFinish).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1));
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(overlay(q).props.pointerEvents).toBe('none');
  });

  it('does not fire the safety timeout once play has started', async () => {
    const onFinish = jest.fn();
    const { rerender } = await render(wrap(<LaunchAnimation play={false} onFinish={onFinish} />));
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.safety - 100));
    await rerender(wrap(<LaunchAnimation play onFinish={onFinish} />));
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.total));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('is hidden from screen readers', async () => {
    const q = await render(wrap(<LaunchAnimation play={false} onFinish={jest.fn()} />));
    expect(overlay(q).props.accessibilityElementsHidden).toBe(true);
  });

  it('measures the outline paths for the draw-on dash', () => {
    expect(pathLength('M0,0L30,40')).toBeCloseTo(50);
    expect(pathLength('M0,0H10V10Z')).toBeCloseTo(20 + Math.SQRT2 * 10);
    expect(pathLength('M334,566A52,52 0 0 0 438,566Z')).toBeCloseTo(Math.PI * 52 + 104);
    const side = TILE - OUTLINE_WIDTH;
    const r = TILE_RADIUS - OUTLINE_WIDTH / 2;
    expect(pathLength(TILE_OUTLINE)).toBeCloseTo(4 * (side - 2 * r) + 2 * Math.PI * r);
    expect(() => pathLength('m0,0l10,10')).toThrow();
  });
});
