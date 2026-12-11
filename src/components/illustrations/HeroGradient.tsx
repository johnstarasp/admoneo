import { memo } from 'react';
import { LinearGradient, Stop } from 'react-native-svg';

import type { IllustrationColors } from '@/theme';

type HeroGradientProps = {
  id: string;
  colors: IllustrationColors;
  /** Gradient ends in user space; across each shape's own box (top-left to bottom-right) when left out. */
  span?: { x1: number; y1: number; x2: number; y2: number };
};

/** The brand gradient (periwinkle to pink-violet) for an illustration's hero shape. Draw inside Defs. */
export const HeroGradient = memo(({ id, colors, span }: HeroGradientProps) =>
  span ? (
    <LinearGradient id={id} gradientUnits="userSpaceOnUse" x1={span.x1} y1={span.y1} x2={span.x2} y2={span.y2}>
      <Stop offset="0" stopColor={colors.gradientStart} />
      <Stop offset="1" stopColor={colors.gradientEnd} />
    </LinearGradient>
  ) : (
    <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
      <Stop offset="0" stopColor={colors.gradientStart} />
      <Stop offset="1" stopColor={colors.gradientEnd} />
    </LinearGradient>
  ),
);
HeroGradient.displayName = 'HeroGradient';
