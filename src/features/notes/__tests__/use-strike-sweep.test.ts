import { act, renderHook } from '@testing-library/react-native';
import { useState } from 'react';
import * as Reanimated from 'react-native-reanimated';

import { STRIKE_SWEEP_MS } from '../constants';
import { useStrikeSweep } from '../use-strike-sweep';

const makeSharedValue = Reanimated.useSharedValue;

describe('useStrikeSweep', () => {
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

  it('sweeps the strike-through in once for a just-ticked item, then hands over to the plain one', async () => {
    const { result } = await renderHook(() => useStrikeSweep(true));
    expect(result.current.sweeping).toBe(true);
    await act(async () => jest.advanceTimersByTime(STRIKE_SWEEP_MS));
    expect(result.current.sweeping).toBe(false);
  });

  it('does nothing for an item that was already done', async () => {
    const { result } = await renderHook(() => useStrikeSweep(false));
    expect(result.current.sweeping).toBe(false);
  });

  it('does nothing with Reduce Motion', async () => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
    const { result } = await renderHook(() => useStrikeSweep(true));
    expect(result.current.sweeping).toBe(false);
  });
});
