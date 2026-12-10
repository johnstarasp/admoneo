import { useLayoutEffect } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { useNativeGesture, usePanGesture, useSimultaneousGestures } from 'react-native-gesture-handler';
import {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { motion } from '@/theme';

import { SHEET_DRAG_START, SHEET_SCROLL_EVENT_THROTTLE } from './constants';
import { shouldCloseSheet } from './sheet-drag';

/**
 * Drag a bottom sheet down to close it: from its handle and header at any time, and from its list once the list is
 * scrolled to the top. Past a threshold or on a fast fling it closes; otherwise it springs back (jumps back with
 * Reduce Motion).
 */
export const useSheetDrag = (visible: boolean, onClose: () => void) => {
  const reduceMotion = useReducedMotion();
  /** How far the sheet is pulled down. */
  const offset = useSharedValue(0);
  const height = useSharedValue(0);
  const scrollY = useSharedValue(0);
  /** The list pan's translation at its previous update: the list moves the sheet only by what it adds at the top. */
  const lastY = useSharedValue(0);

  // Each opening starts with the sheet in place and its list at the top (a new list mounts), before the first frame:
  // a sheet closed by a drag must not flash shifted, and an old scroll position must not block the pull-down.
  useLayoutEffect(() => {
    if (!visible) return;
    offset.set(0);
    scrollY.set(0);
    lastY.set(0);
  }, [visible, offset, scrollY, lastY]);

  const release = (velocityY: number) => {
    'worklet';
    if (shouldCloseSheet(offset.get(), velocityY, height.get())) {
      scheduleOnRN(onClose);
    } else {
      offset.set(reduceMotion ? 0 : withSpring(0, motion.spring));
    }
  };

  const headerPan = usePanGesture({
    activeOffsetY: [-SHEET_DRAG_START, SHEET_DRAG_START],
    onUpdate: (e) => {
      'worklet';
      offset.set(Math.max(0, e.translationY));
    },
    onDeactivate: (e) => {
      'worklet';
      release(e.velocityY);
    },
  });

  const listScroll = useNativeGesture({});
  const listPan = usePanGesture({
    activeOffsetY: SHEET_DRAG_START,
    onActivate: (e) => {
      'worklet';
      lastY.set(e.translationY);
    },
    onUpdate: (e) => {
      'worklet';
      const delta = e.translationY - lastY.get();
      lastY.set(e.translationY);
      if (scrollY.get() <= 0 || offset.get() > 0) offset.set(Math.max(0, offset.get() + delta));
    },
    onDeactivate: (e) => {
      'worklet';
      if (offset.get() > 0) release(e.velocityY);
    },
  });
  const listGesture = useSimultaneousGestures(listScroll, listPan);

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.set(e.contentOffset.y);
  });
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));
  const onSheetLayout = (e: LayoutChangeEvent) => height.set(e.nativeEvent.layout.height);

  return {
    headerGesture: headerPan,
    listGesture,
    sheetStyle,
    onSheetLayout,
    /** What the sheet's list spreads: scroll position for the pull-down, and no bounce at the top (it would fight it). */
    list: { onScroll, scrollEventThrottle: SHEET_SCROLL_EVENT_THROTTLE, bounces: false },
    animationType: reduceMotion ? ('fade' as const) : ('slide' as const),
  };
};

export type SheetListProps = ReturnType<typeof useSheetDrag>['list'];
