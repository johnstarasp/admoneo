import { act, renderHook } from '@testing-library/react-native';
import { useState } from 'react';
import { Platform } from 'react-native';
import * as Reanimated from 'react-native-reanimated';

import { DIALOG_START_SCALE } from '../constants';
import { useDialogPresence } from '../use-dialog-presence';

const makeSharedValue = Reanimated.useSharedValue;
type Timing = { to: number; duration?: number; done?: (finished: boolean) => void };
let timings: Timing[] = [];

type Props = { visible: boolean; onDismiss?: () => void };
const renderPresence = (props: Props) =>
  renderHook((p: Props) => useDialogPresence(p.visible, p.onDismiss), { initialProps: props });

describe('useDialogPresence', () => {
  beforeEach(() => {
    timings = [];
    jest
      .spyOn(Reanimated, 'useSharedValue')
      .mockImplementation(((init: unknown) => useState(() => makeSharedValue(init))[0]) as never);
    jest.spyOn(Reanimated, 'withTiming').mockImplementation(((to: number, c?: { duration?: number }, done?: (f: boolean) => void) => {
      timings.push({ to, duration: c?.duration, done });
      return to;
    }) as never);
  });
  afterEach(() => jest.restoreAllMocks());

  it('dims at once and fades and scales the card in subtly', async () => {
    const { result, rerender } = await renderPresence({ visible: false });
    expect(result.current.mounted).toBe(false);
    await rerender({ visible: true });
    expect(result.current.mounted).toBe(true);
    expect(result.current.scrim.get()).toBe(1);
    expect(timings.map((x) => x.to)).toEqual([1]);
    expect(DIALOG_START_SCALE).toBeGreaterThan(0.9);
  });

  it('with Reduce Motion it shows plainly, and goes at once', async () => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
    const { result, rerender } = await renderPresence({ visible: true });
    expect(timings).toHaveLength(0);
    expect(result.current.card.get()).toBe(1);
    await rerender({ visible: false });
    expect(timings.every((x) => x.duration === 0)).toBe(true);
    await act(async () => timings.find((x) => x.done)?.done?.(true));
    expect(result.current.mounted).toBe(false);
  });

  it('fades out, then unmounts; Android then reports it has gone', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const onDismiss = jest.fn();
    const { result, rerender } = await renderPresence({ visible: true, onDismiss });
    timings = [];
    await rerender({ visible: false, onDismiss });
    expect(result.current.mounted).toBe(true);
    const last = timings.find((x) => x.done);
    await act(async () => last?.done?.(true));
    expect(result.current.mounted).toBe(false);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
