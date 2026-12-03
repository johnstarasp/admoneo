import { act, fireEvent, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { ThemeProvider } from '@/theme';

import { resetLaunchStore } from '../launch/launch-store';
import { parseLaunchVariant, type LaunchVariant } from '../launch/variant';
import { LAUNCH_TIMING, LaunchAnimation } from '../LaunchAnimation';

let mockReduceMotion = false;
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual<object>('react-native-reanimated/mock'),
  useReducedMotion: () => mockReduceMotion,
}));

const wrap = (children: ReactNode) => <ThemeProvider preference="light">{children}</ThemeProvider>;
const overlay = (q: { getByTestId: (id: string, o: object) => { props: Record<string, unknown> } }) =>
  q.getByTestId('launch-animation', { includeHiddenElements: true });

describe('parseLaunchVariant', () => {
  it('accepts A, B and C (any case) and defaults to C', () => {
    expect(parseLaunchVariant('A')).toBe('A');
    expect(parseLaunchVariant(' b ')).toBe('B');
    expect(parseLaunchVariant('C')).toBe('C');
    expect(parseLaunchVariant(undefined)).toBe('C');
    expect(parseLaunchVariant('Z')).toBe('C');
  });
});

describe.each<LaunchVariant>(['A', 'B', 'C'])('LaunchAnimation variant %s', (variant) => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockReduceMotion = false;
    resetLaunchStore();
  });
  afterEach(() => jest.useRealTimers());

  it('waits for play, then finishes once after its timeline and releases touches at the exit', async () => {
    const onFinish = jest.fn();
    const q = await render(wrap(<LaunchAnimation variant={variant} play={false} onFinish={onFinish} />));
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.total[variant]));
    expect(onFinish).not.toHaveBeenCalled();

    await q.rerender(wrap(<LaunchAnimation variant={variant} play onFinish={onFinish} />));
    expect(overlay(q).props.pointerEvents).toBe('auto');
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.exitAt));
    expect(overlay(q).props.pointerEvents).toBe('none');
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.total[variant] - LAUNCH_TIMING.exitAt));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('tap skips with a short fade', async () => {
    const onFinish = jest.fn();
    const q = await render(wrap(<LaunchAnimation variant={variant} play onFinish={onFinish} />));
    await act(async () => fireEvent(overlay(q) as never, 'touchEnd'));
    expect(overlay(q).props.pointerEvents).toBe('none');
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.skipFade));
    expect(onFinish).toHaveBeenCalledTimes(1);
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.safety));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('with Reduce Motion, only crossfades for 200 ms and never blocks touches', async () => {
    mockReduceMotion = true;
    const onFinish = jest.fn();
    const q = await render(wrap(<LaunchAnimation variant={variant} play onFinish={onFinish} />));
    expect(overlay(q).props.pointerEvents).toBe('none');
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.reducedFade));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('releases the screen on its own if play never starts', async () => {
    const onFinish = jest.fn();
    const q = await render(wrap(<LaunchAnimation variant={variant} play={false} onFinish={onFinish} />));
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.safety - 1));
    expect(onFinish).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1));
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(overlay(q).props.pointerEvents).toBe('none');
  });

  it('is hidden from screen readers', async () => {
    const q = await render(wrap(<LaunchAnimation variant={variant} play={false} onFinish={jest.fn()} />));
    expect(overlay(q).props.accessibilityElementsHidden).toBe(true);
  });
});
