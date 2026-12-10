import { act, renderHook } from '@testing-library/react-native';
import { useLayoutEffect, useState } from 'react';
import * as Reanimated from 'react-native-reanimated';

import { SHEET_SCROLL_EVENT_THROTTLE } from '../constants';
import { useSheetDrag } from '../use-sheet-drag';

type Callbacks = { onActivate: (e: object) => void; onUpdate: (e: object) => void };
type Drag = ReturnType<typeof useSheetDrag>;

/**
 * Reanimated's jest mock makes a new shared value on every render, never re-runs a style and never calls a scroll
 * handler: keep shared values across renders, and read the style and scroll by hand.
 */
const makeSharedValue = Reanimated.useSharedValue;
let sheetStyle: () => { transform: { translateY: number }[] } = () => ({ transform: [{ translateY: 0 }] });
const sheetOffset = () => sheetStyle().transform[0].translateY;

const listPan = (drag: Drag) => (drag.listGesture as unknown as { gestures: { config: Callbacks }[] }).gestures[1].config;
const headerPan = (drag: Drag) => (drag.headerGesture as unknown as { config: Callbacks }).config;
const scrollTo = (drag: Drag, y: number) => (drag.list.onScroll as unknown as (e: object) => void)({ contentOffset: { y } });

describe('useSheetDrag', () => {
  beforeEach(() => {
    jest
      .spyOn(Reanimated, 'useSharedValue')
      .mockImplementation(((init: unknown) => useState(() => makeSharedValue(init))[0]) as never);
    jest.spyOn(Reanimated, 'useAnimatedScrollHandler').mockImplementation(((handler: (e: object) => void) =>
      (e: object) => handler(e)) as never);
    jest.spyOn(Reanimated, 'useAnimatedStyle').mockImplementation(((style: typeof sheetStyle) => {
      sheetStyle = style;
      return style();
    }) as never);
  });
  afterEach(() => jest.restoreAllMocks());

  it('pulls the sheet down from the list only once the list is at its top', async () => {
    const { result } = await renderHook(() => useSheetDrag(true, jest.fn()));
    scrollTo(result.current, 300);
    listPan(result.current).onActivate({ translationY: 0 });
    listPan(result.current).onUpdate({ translationY: 40 });
    expect(sheetOffset()).toBe(0);
    scrollTo(result.current, 0);
    listPan(result.current).onUpdate({ translationY: 70 });
    expect(sheetOffset()).toBe(30);
  });

  it('forgets the list scroll of the last opening: a pull down at the top of a reopened sheet moves it', async () => {
    const { result, rerender } = await renderHook((p: { visible: boolean }) => useSheetDrag(p.visible, jest.fn()), {
      initialProps: { visible: true },
    });
    scrollTo(result.current, 300);
    await rerender({ visible: false });
    await rerender({ visible: true });

    listPan(result.current).onActivate({ translationY: 0 });
    listPan(result.current).onUpdate({ translationY: 40 });
    expect(sheetOffset()).toBe(40);
  });

  it('puts a sheet closed by a drag back in place before a reopened one is drawn', async () => {
    const seen: number[] = [];
    const { result, rerender } = await renderHook(
      (p: { visible: boolean }) => {
        const drag = useSheetDrag(p.visible, jest.fn());
        // Runs after the hook's own layout effects, before the frame is drawn.
        useLayoutEffect(() => {
          if (p.visible) seen.push(sheetOffset());
        }, [p.visible]);
        return drag;
      },
      { initialProps: { visible: true } },
    );
    await act(async () => headerPan(result.current).onUpdate({ translationY: 200 }));
    await rerender({ visible: false });
    seen.length = 0;
    await rerender({ visible: true });
    expect(seen).toEqual([0]);
  });

  it('asks the list for scroll events often enough to follow a pull', async () => {
    const { result } = await renderHook(() => useSheetDrag(true, jest.fn()));
    expect(result.current.list.scrollEventThrottle).toBe(SHEET_SCROLL_EVENT_THROTTLE);
  });
});
