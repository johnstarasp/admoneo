import { renderHook } from '@testing-library/react-native';
import type { GestureType } from 'react-native-gesture-handler';

import { DRAG_DELAY_MS } from '../constants';
import { useHandleDragHold } from '../use-handle-drag-hold';
import { useHandleDragPan } from '../use-handle-drag-pan';

type HoldInternals = {
  handlerName: string;
  config: { minDurationMs?: number; shouldCancelWhenOutside?: boolean; simultaneousWith?: unknown[] };
  handlers: { onStart?: (e: unknown, success?: boolean) => void };
};

const internals = (g: GestureType | undefined) => g as unknown as HoldInternals;

describe('useHandleDragHold', () => {
  it('is a native long press of the drag delay: no JS touch that a scroll or a swipe could cancel', async () => {
    const pan = (await renderHook(() => useHandleDragPan())).result.current;
    const { result } = await renderHook(() => useHandleDragHold(jest.fn(), pan));
    const hold = internals(result.current);
    expect(hold.handlerName).toBe('LongPressGestureHandler');
    expect(hold.config.minDurationMs).toBe(DRAG_DELAY_MS);
    // Dragging the lifted row leaves the handle: that must not end the hold.
    expect(hold.config.shouldCancelWhenOutside).toBe(false);
  });

  it("runs alongside the list's drag pan, so lifting the row never cancels the pan that moves it", async () => {
    const pan = (await renderHook(() => useHandleDragPan())).result.current;
    const { result } = await renderHook(() => useHandleDragHold(jest.fn(), pan));
    expect(internals(result.current).config.simultaneousWith).toContain(pan);
  });

  it('starts the drag once the hold is recognised', async () => {
    const pan = (await renderHook(() => useHandleDragPan())).result.current;
    const onDragStart = jest.fn();
    const { result } = await renderHook(() => useHandleDragHold(onDragStart, pan));
    internals(result.current).handlers.onStart?.({}, true);
    expect(onDragStart).toHaveBeenCalledTimes(1);
  });

  it('is none while dragging is off', async () => {
    const pan = (await renderHook(() => useHandleDragPan())).result.current;
    const { result } = await renderHook(() => useHandleDragHold(undefined, pan));
    expect(result.current).toBeUndefined();
  });

  it('keeps the same gesture across renders while its inputs stay the same', async () => {
    const pan = (await renderHook(() => useHandleDragPan())).result.current;
    const onDragStart = jest.fn();
    const hook = await renderHook(() => useHandleDragHold(onDragStart, pan));
    const first = hook.result.current;
    await hook.rerender({});
    expect(hook.result.current).toBe(first);
  });
});
