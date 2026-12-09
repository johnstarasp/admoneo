import { useMemo } from 'react';
import { Gesture, type PanGesture } from 'react-native-gesture-handler';

import { DRAG_HANDLE_STRIP_WIDTH } from './constants';

/**
 * The pan a reorderable list uses to move a lifted row, limited to the drag handles' strip on the right. The
 * library's default pan covers the whole row: it swallowed swipes (the page did not scroll on iOS) and long
 * presses. One per list: a gesture cannot be shared between lists.
 *
 * react-native-reorderable-list types its `panGesture` prop with gesture-handler 3's `PanGesture`, but builds on
 * it with the `Gesture.Pan()` builder API (its own default is `Gesture.Pan()`), so that is what it gets.
 */
export const useHandleDragPan = (): PanGesture =>
  useMemo(() => Gesture.Pan().hitSlop({ right: 0, width: DRAG_HANDLE_STRIP_WIDTH }) as unknown as PanGesture, []);
