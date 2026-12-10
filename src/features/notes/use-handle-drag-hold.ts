import { useMemo } from 'react';
import { Gesture, type GestureType, type PanGesture } from 'react-native-gesture-handler';

import { DRAG_DELAY_MS } from './constants';

/**
 * The hold on a drag handle that lifts its row: a native long press, run alongside the list's drag pan.
 *
 * It used to be a JS Pressable's long press. That touch lives on the JS side, where native gestures that take over
 * (the page's scroll, a row's swipe, the list's pan once the finger moves) end it, and its timer runs on the JS
 * thread. A native long press is timed on the UI side, is never ended by the pan (declared simultaneous), and keeps
 * going when the finger leaves the handle, so a held handle always lifts its row.
 *
 * Undefined while dragging is off (no handle).
 */
export const useHandleDragHold = (
  onDragStart: (() => void) | undefined,
  listPan: PanGesture,
): GestureType | undefined =>
  useMemo(() => {
    if (!onDragStart) return undefined;
    return Gesture.LongPress()
      .minDuration(DRAG_DELAY_MS)
      .shouldCancelWhenOutside(false)
      .simultaneousWithExternalGesture(listPan as unknown as GestureType)
      .runOnJS(true)
      .onStart(() => onDragStart());
  }, [onDragStart, listPan]);
