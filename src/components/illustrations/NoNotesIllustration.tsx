import { memo } from 'react';
import Svg, { Circle, Defs, G, Path, Rect } from 'react-native-svg';

import { GRADIENT_FILL, GRADIENT_ID, ILLUSTRATION_VIEWBOX } from './constants';
import { HeroGradient } from './HeroGradient';
import { IllustrationBackdrop } from './IllustrationBackdrop';
import { PENCIL_POINT, PENCIL_WOOD } from './paths';
import { Sparkle } from './Sparkle';
import type { IllustrationProps } from './types';

/** No notes: a small stack of blank note paper and a pencil, ready to write. */
export const NoNotesIllustration = memo(({ colors, size }: IllustrationProps) => (
  <Svg width={size} height={size} viewBox={ILLUSTRATION_VIEWBOX}>
    <Defs>
      <HeroGradient id={GRADIENT_ID.noNotes} colors={colors} />
    </Defs>
    <IllustrationBackdrop colors={colors} />
    <Rect
      x={38}
      y={40}
      width={68}
      height={86}
      rx={11}
      fill={colors.paperBack}
      stroke={colors.paperEdge}
      strokeWidth={2}
      transform="rotate(-10 72 83)"
    />
    <G transform="rotate(4 80 80)">
      <Rect x={45} y={36} width={68} height={88} rx={11} fill={colors.paper} stroke={colors.paperEdge} strokeWidth={2} />
      <Rect x={56} y={50} width={28} height={7} rx={3.5} fill={colors.accentSoft} />
      <Rect x={56} y={66} width={44} height={5} rx={2.5} fill={colors.line} />
      <Rect x={56} y={77} width={38} height={5} rx={2.5} fill={colors.line} />
      <Rect x={56} y={88} width={44} height={5} rx={2.5} fill={colors.line} />
      <Rect x={56} y={99} width={20} height={5} rx={2.5} fill={colors.line} />
    </G>
    <G transform="translate(122 30) rotate(34)">
      <Rect x={-7} y={0} width={14} height={11} rx={4} fill={colors.sparkle} />
      <Rect x={-7} y={8} width={14} height={8} fill={colors.accentSoft} />
      <Rect x={-7} y={16} width={14} height={47} fill={GRADIENT_FILL.noNotes} />
      <Path d={PENCIL_WOOD} fill={colors.paperBack} stroke={colors.paperEdge} strokeWidth={1.5} strokeLinejoin="round" />
      <Path d={PENCIL_POINT} fill={colors.accent} />
    </G>
    <Sparkle x={30} y={44} r={6.5} color={colors.sparkle} />
    <Sparkle x={138} y={96} r={4.5} color={colors.sparkleAlt} />
    <Circle cx={28} cy={110} r={3} fill={colors.sparkleAlt} />
    <Circle cx={60} cy={24} r={2.5} fill={colors.sparkle} />
  </Svg>
));
NoNotesIllustration.displayName = 'NoNotesIllustration';
