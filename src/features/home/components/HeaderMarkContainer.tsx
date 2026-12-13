import { useCallback, useEffect, useRef, type ComponentRef } from 'react';
import type { View } from 'react-native';
import { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { HEADER_MARK_FADE } from '@/components/launch/geometry';
import {
  NO_RECT,
  registerHeaderMarkMeasure,
  setHeaderMarkRect,
  useHeaderMarkRevealed,
} from '@/components/launch/launch-store';
import { useTheme } from '@/theme';

import { HeaderMark } from './HeaderMark';

/**
 * The launch animation's tile lands exactly on the header mark, so this reports the mark's window position
 * and keeps it invisible until the tile has landed, then fades it in (already shown after the first launch).
 */
export const HeaderMarkContainer = ({ size }: { size: number }) => {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const revealed = useHeaderMarkRevealed();
  const { scheme } = useTheme();
  const measure = useCallback(() => {
    ref.current?.measureInWindow((x, y, width, height) => setHeaderMarkRect({ x, y, width, height }));
  }, []);
  useEffect(() => {
    registerHeaderMarkMeasure(measure);
    return () => {
      registerHeaderMarkMeasure(null);
      setHeaderMarkRect(NO_RECT); // no stale landing target once Home is gone
    };
  }, [measure]);
  const opacity = useSharedValue(revealed ? 1 : 0);
  useEffect(() => {
    if (revealed) opacity.set(withTiming(1, { duration: HEADER_MARK_FADE }));
  }, [revealed, opacity]);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <HeaderMark size={size} dark={scheme === 'dark'} ref={ref} onLayout={measure} fadeStyle={fadeStyle} />;
};
