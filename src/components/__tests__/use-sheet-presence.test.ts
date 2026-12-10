import { act, renderHook } from '@testing-library/react-native';
import { useState } from 'react';
import { Platform } from 'react-native';
import * as Reanimated from 'react-native-reanimated';

import { motion } from '@/theme';

import { useSheetPresence } from '../use-sheet-presence';

/** Reanimated's jest mock makes a new shared value on every render: keep them across renders. */
const makeSharedValue = Reanimated.useSharedValue;
type Timing = { to: number; duration?: number; done?: (finished: boolean) => void };
let timings: Timing[] = [];
const lastTo = (to: number) => timings.filter((x) => x.to === to).at(-1);

type Props = { visible: boolean; onDismiss?: () => void };
const renderPresence = (props: Props) =>
  renderHook((p: Props) => useSheetPresence(p.visible, p.onDismiss), { initialProps: props });

describe('useSheetPresence', () => {
  beforeEach(() => {
    timings = [];
    jest
      .spyOn(Reanimated, 'useSharedValue')
      .mockImplementation(((init: unknown) => useState(() => makeSharedValue(init))[0]) as never);
    jest.spyOn(Reanimated, 'withTiming').mockImplementation(((to: number, config: { duration?: number }, done?: (finished: boolean) => void) => {
      timings.push({ to, duration: config?.duration, done });
      return to;
    }) as never);
  });
  afterEach(() => jest.restoreAllMocks());

  it('dims the whole screen the moment it opens; the panel waits below the screen, then slides up on its first layout', async () => {
    const { result, rerender } = await renderPresence({ visible: false });
    expect(result.current.mounted).toBe(false);
    await rerender({ visible: true });
    expect(result.current.mounted).toBe(true);
    expect(result.current.scrim.get()).toBe(1);
    expect(timings.filter((x) => x.to === 1)).toHaveLength(0);
    expect(result.current.enter.get()).toBeGreaterThan(0);
    await act(async () => result.current.onPanelLayout(320));
    expect(lastTo(0)?.duration).toBe(motion.normal);
    expect(result.current.enter.get()).toBe(0);
    // A later layout (the rows changed) does not slide it again.
    timings = [];
    await act(async () => result.current.onPanelLayout(400));
    expect(timings).toHaveLength(0);
  });

  it('with Reduce Motion the panel does not slide: it fades in where it rests', async () => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
    const { result, rerender } = await renderPresence({ visible: false });
    await rerender({ visible: true });
    expect(result.current.enter.get()).toBe(0);
    expect(result.current.scrim.get()).toBe(1);
    expect(lastTo(1)?.duration).toBe(motion.fast);
    await act(async () => result.current.onPanelLayout(320));
    expect(result.current.enter.get()).toBe(0);
  });

  it('closing slides the panel down by its height and fades the dim with it, then unmounts', async () => {
    const onDismiss = jest.fn();
    const { result, rerender } = await renderPresence({ visible: true, onDismiss });
    await act(async () => result.current.onPanelLayout(320));
    await rerender({ visible: false, onDismiss });
    expect(result.current.mounted).toBe(true);
    const slide = lastTo(320);
    const dim = lastTo(0);
    expect(slide?.duration).toBe(motion.normal);
    expect(dim?.duration).toBe(motion.normal);
    await act(async () => dim?.done?.(true));
    expect(result.current.mounted).toBe(false);
    // iOS: the modal reports its own dismissal.
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('Android (no dismiss event): reports it has gone once the panel is down', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const onDismiss = jest.fn();
    const { result, rerender } = await renderPresence({ visible: true, onDismiss });
    await act(async () => result.current.onPanelLayout(320));
    await rerender({ visible: false, onDismiss });
    expect(onDismiss).not.toHaveBeenCalled();
    await act(async () => lastTo(0)?.done?.(true));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('reopened while closing: the cut-short close does not unmount it', async () => {
    const { result, rerender } = await renderPresence({ visible: true });
    await act(async () => result.current.onPanelLayout(320));
    await rerender({ visible: false });
    const dim = lastTo(0);
    await rerender({ visible: true });
    await act(async () => dim?.done?.(false));
    expect(result.current.mounted).toBe(true);
    expect(result.current.enter.get()).toBe(0);
  });
});
