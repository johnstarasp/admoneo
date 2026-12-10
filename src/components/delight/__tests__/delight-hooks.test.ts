import { act, renderHook } from '@testing-library/react-native';
import { useState } from 'react';
import * as Reanimated from 'react-native-reanimated';

import { CHECK_DRAW_MS, CONFETTI_MS } from '../constants';
import { useCheckDraw } from '../use-check-draw';
import { useConfetti } from '../use-confetti';
import { useIdleFloat } from '../use-idle-float';
import { useSuccessPulse } from '../use-success-pulse';

const makeSharedValue = Reanimated.useSharedValue;
let timings: { to: number; duration?: number }[] = [];
let repeats = 0;
let sequences = 0;
let cancels = 0;

describe('delight hooks', () => {
  beforeEach(() => {
    timings = [];
    repeats = 0;
    sequences = 0;
    cancels = 0;
    jest
      .spyOn(Reanimated, 'useSharedValue')
      .mockImplementation(((init: unknown) => useState(() => makeSharedValue(init))[0]) as never);
    jest.spyOn(Reanimated, 'withTiming').mockImplementation(((to: number, c?: { duration?: number }) => {
      timings.push({ to, duration: c?.duration });
      return to;
    }) as never);
    jest.spyOn(Reanimated, 'withRepeat').mockImplementation(((a: unknown) => {
      repeats += 1;
      return a;
    }) as never);
    jest.spyOn(Reanimated, 'withSequence').mockImplementation(((...a: unknown[]) => {
      sequences += 1;
      return a[a.length - 1];
    }) as never);
    jest.spyOn(Reanimated, 'cancelAnimation').mockImplementation((() => {
      cancels += 1;
    }) as never);
  });
  afterEach(() => jest.restoreAllMocks());

  describe('useCheckDraw', () => {
    it('draws the check in over CHECK_DRAW_MS', async () => {
      const { result } = await renderHook(() => useCheckDraw());
      expect(result.current.progress.get()).toBe(0);
      await act(async () => result.current.draw());
      expect(timings).toEqual([{ to: 1, duration: CHECK_DRAW_MS }]);
      expect(result.current.progress.get()).toBe(1);
    });

    it('with Reduce Motion shows it drawn at once', async () => {
      jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
      const { result } = await renderHook(() => useCheckDraw());
      await act(async () => result.current.draw());
      expect(timings).toHaveLength(0);
      expect(result.current.progress.get()).toBe(1);
    });
  });

  describe('useConfetti', () => {
    it('bursts on one shared progress over CONFETTI_MS', async () => {
      const colors = ['colour-111', 'colour-222'];
      const { result } = await renderHook(() => useConfetti(colors));
      expect(result.current.pieces.length).toBeGreaterThan(0);
      await act(async () => result.current.burst());
      expect(timings).toEqual([{ to: 1, duration: CONFETTI_MS }]);
      await act(async () => result.current.stop());
      expect(result.current.progress.get()).toBe(0);
    });
  });

  describe('useIdleFloat', () => {
    it('loops only while active, and stops when the screen loses focus', async () => {
      const { rerender } = await renderHook((p: { active: boolean }) => useIdleFloat(p.active), {
        initialProps: { active: true },
      });
      expect(repeats).toBe(1);
      await rerender({ active: false });
      expect(cancels).toBeGreaterThan(0);
      expect(repeats).toBe(1);
    });

    it('never moves with Reduce Motion', async () => {
      jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
      await renderHook(() => useIdleFloat(true));
      expect(repeats).toBe(0);
    });
  });

  describe('useSuccessPulse', () => {
    it('pulses when the key changes, never on mount', async () => {
      const { rerender } = await renderHook((p: { k: number }) => useSuccessPulse(p.k), { initialProps: { k: 0 } });
      expect(sequences).toBe(0);
      await rerender({ k: 1 });
      expect(sequences).toBe(1);
      await rerender({ k: 1 });
      expect(sequences).toBe(1);
    });

    it('does not move with Reduce Motion', async () => {
      jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
      const { rerender } = await renderHook((p: { k: number }) => useSuccessPulse(p.k), { initialProps: { k: 0 } });
      await rerender({ k: 1 });
      expect(sequences).toBe(0);
    });
  });
});
