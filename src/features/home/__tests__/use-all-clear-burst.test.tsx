import { act, renderHook } from '@testing-library/react-native';
import { useState, type ReactNode } from 'react';
import * as Reanimated from 'react-native-reanimated';

import { CONFETTI_COUNT } from '@/components/delight/constants';
import { ThemeProvider } from '@/theme';

import { ALL_CLEAR_MS } from '../components/constants';
import { useAllClearBurst } from '../use-all-clear-burst';

const makeSharedValue = Reanimated.useSharedValue;
const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider preference="light">{children}</ThemeProvider>;
const renderBurst = (runKey: number) =>
  renderHook((p: { runKey: number }) => useAllClearBurst(p.runKey), { initialProps: { runKey }, wrapper });

describe('useAllClearBurst', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest
      .spyOn(Reanimated, 'useSharedValue')
      .mockImplementation(((init: unknown) => useState(() => makeSharedValue(init))[0]) as never);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('stays hidden on mount, even with an old run key', async () => {
    const { result } = await renderBurst(3);
    expect(result.current.visible).toBe(false);
  });

  it('shows for ALL_CLEAR_MS with confetti in the palette when the key goes up, then goes', async () => {
    const { result, rerender } = await renderBurst(0);
    await rerender({ runKey: 1 });
    expect(result.current.visible).toBe(true);
    expect(result.current.showConfetti).toBe(true);
    expect(result.current.pieces).toHaveLength(CONFETTI_COUNT);
    expect(result.current.progress.get()).toBe(1);
    await act(async () => jest.advanceTimersByTime(ALL_CLEAR_MS));
    expect(result.current.visible).toBe(false);
    expect(result.current.progress.get()).toBe(0);
  });

  it('with Reduce Motion the badge just appears: no confetti', async () => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
    const { result, rerender } = await renderBurst(0);
    await rerender({ runKey: 1 });
    expect(result.current.visible).toBe(true);
    expect(result.current.showConfetti).toBe(false);
    expect(result.current.progress.get()).toBe(0);
  });
});
