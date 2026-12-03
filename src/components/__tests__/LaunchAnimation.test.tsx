import { act, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { ThemeProvider } from '@/theme';

import { LAUNCH_TIMING, LaunchAnimation } from '../LaunchAnimation';

let mockReduceMotion = false;
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual<object>('react-native-reanimated/mock'),
  useReducedMotion: () => mockReduceMotion,
}));

const wrap = (children: ReactNode) => <ThemeProvider preference="light">{children}</ThemeProvider>;

describe('LaunchAnimation', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockReduceMotion = false;
  });
  afterEach(() => jest.useRealTimers());

  it('covers the screen and waits for play before starting', async () => {
    const onFinish = jest.fn();
    const { getByTestId } = await render(wrap(<LaunchAnimation play={false} onFinish={onFinish} />));
    expect(getByTestId('launch-animation', { includeHiddenElements: true })).toBeTruthy();
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.total * 2));
    expect(onFinish).not.toHaveBeenCalled();
  });

  it('calls onFinish once after the full timeline, and stops taking touches while fading', async () => {
    const onFinish = jest.fn();
    const { getByTestId } = await render(wrap(<LaunchAnimation play onFinish={onFinish} />));
    expect(getByTestId('launch-animation', { includeHiddenElements: true }).props.pointerEvents).toBe('auto');

    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.fadeStart));
    expect(getByTestId('launch-animation', { includeHiddenElements: true }).props.pointerEvents).toBe('none');
    expect(onFinish).not.toHaveBeenCalled();

    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.total - LAUNCH_TIMING.fadeStart));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('with Reduce Motion, only fades for 200 ms and never blocks touches', async () => {
    mockReduceMotion = true;
    const onFinish = jest.fn();
    const { getByTestId } = await render(wrap(<LaunchAnimation play onFinish={onFinish} />));
    expect(getByTestId('launch-animation', { includeHiddenElements: true }).props.pointerEvents).toBe('none');

    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.reducedFade - 1));
    expect(onFinish).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('releases touches and finishes on its own if play never starts', async () => {
    const onFinish = jest.fn();
    const { getByTestId } = await render(wrap(<LaunchAnimation play={false} onFinish={onFinish} />));
    await act(async () => jest.advanceTimersByTime(LAUNCH_TIMING.safety - 1));
    expect(onFinish).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1));
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(getByTestId('launch-animation', { includeHiddenElements: true }).props.pointerEvents).toBe('none');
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
    const { getByTestId } = await render(wrap(<LaunchAnimation play={false} onFinish={jest.fn()} />));
    expect(getByTestId('launch-animation', { includeHiddenElements: true }).props.accessibilityElementsHidden).toBe(true);
  });
});
