import { memo } from 'react';
import Svg, { Circle, Defs, G, Path } from 'react-native-svg';

import { BADGE, BELL, CHECK, CLAPPER, EARS, KNOB } from '@/components/launch/geometry';

import {
  BELL_BADGE_GAP_R,
  BELL_CHECK_STROKE,
  BELL_GAP_STROKE,
  BELL_GRADIENT,
  BELL_PLACE,
  GRADIENT_FILL,
  GRADIENT_ID,
  ILLUSTRATION_VIEWBOX,
} from './constants';
import { HeroGradient } from './HeroGradient';
import { IllustrationBackdrop } from './IllustrationBackdrop';
import { crescentPath } from './paths';
import { Sparkle } from './Sparkle';
import type { IllustrationProps } from './types';

/** All clear: the brand alarm-clock bell with its check, a calm moon and a few sparkles. */
export const AllClearIllustration = memo(({ colors, size }: IllustrationProps) => (
  <Svg width={size} height={size} viewBox={ILLUSTRATION_VIEWBOX}>
    <Defs>
      <HeroGradient id={GRADIENT_ID.allClear} colors={colors} span={BELL_GRADIENT} />
    </Defs>
    <IllustrationBackdrop colors={colors} />
    <G transform={BELL_PLACE}>
      {EARS.map((d) => (
        <Path key={d} d={d} fill={colors.ear} />
      ))}
      {/* The dome and knob cut a gap into the ears, as in the logo. */}
      <Path d={BELL} fill={colors.disc} stroke={colors.disc} strokeWidth={BELL_GAP_STROKE} strokeLinejoin="round" />
      <Path d={KNOB} fill={colors.disc} stroke={colors.disc} strokeWidth={BELL_GAP_STROKE} strokeLinejoin="round" />
      <Path d={BELL} fill={GRADIENT_FILL.allClear} />
      <Path d={KNOB} fill={GRADIENT_FILL.allClear} />
      <Path d={CLAPPER} fill={GRADIENT_FILL.allClear} />
      <Circle cx={BADGE.cx} cy={BADGE.cy} r={BELL_BADGE_GAP_R} fill={colors.disc} />
      <Circle cx={BADGE.cx} cy={BADGE.cy} r={BADGE.r} fill={colors.mark} />
      <Path
        d={CHECK}
        fill="none"
        stroke={colors.accent}
        strokeWidth={BELL_CHECK_STROKE}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </G>
    <Path d={crescentPath(124, 34)} fill={colors.moon} />
    <Sparkle x={30} y={48} r={7} color={colors.sparkle} />
    <Sparkle x={138} y={78} r={4.5} color={colors.sparkleAlt} />
    <Sparkle x={26} y={108} r={4} color={colors.sparkleAlt} />
    <Circle cx={46} cy={28} r={2.5} fill={colors.sparkleAlt} />
    <Circle cx={128} cy={118} r={3} fill={colors.sparkle} />
  </Svg>
));
AllClearIllustration.displayName = 'AllClearIllustration';
