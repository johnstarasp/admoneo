import { memo } from 'react';
import Svg, { Circle, Defs, G, Path, Rect } from 'react-native-svg';

import { GRADIENT_FILL, GRADIENT_ID, ILLUSTRATION_VIEWBOX } from './constants';
import { HeroGradient } from './HeroGradient';
import { IllustrationBackdrop } from './IllustrationBackdrop';
import { LENS_GLINT } from './paths';
import { Sparkle } from './Sparkle';
import type { IllustrationProps } from './types';

/** No results: a magnifier over an empty card. */
export const NoResultsIllustration = memo(({ colors, size }: IllustrationProps) => (
  <Svg width={size} height={size} viewBox={ILLUSTRATION_VIEWBOX}>
    <Defs>
      <HeroGradient id={GRADIENT_ID.noResults} colors={colors} />
    </Defs>
    <IllustrationBackdrop colors={colors} />
    <Rect
      x={34}
      y={42}
      width={70}
      height={84}
      rx={12}
      fill={colors.paperBack}
      stroke={colors.paperEdge}
      strokeWidth={2}
      transform="rotate(-9 69 84)"
    />
    <Rect x={44} y={36} width={70} height={86} rx={12} fill={colors.paper} stroke={colors.paperEdge} strokeWidth={2} />
    <Rect x={55} y={50} width={30} height={7} rx={3.5} fill={colors.accentSoft} />
    <Rect x={55} y={65} width={46} height={5} rx={2.5} fill={colors.line} />
    <Rect x={55} y={76} width={36} height={5} rx={2.5} fill={colors.line} />
    <Rect x={55} y={87} width={24} height={5} rx={2.5} fill={colors.line} />
    <G transform="rotate(-45 106 100)">
      <Rect x={101} y={121} width={10} height={26} rx={5} fill={GRADIENT_FILL.noResults} />
    </G>
    <Circle cx={106} cy={100} r={21} fill={colors.paper} fillOpacity={0.85} stroke={GRADIENT_FILL.noResults} strokeWidth={8} />
    <Path d={LENS_GLINT} fill="none" stroke={colors.accentSoft} strokeWidth={4} strokeLinecap="round" />
    <Sparkle x={30} y={36} r={6} color={colors.sparkle} />
    <Sparkle x={136} y={50} r={4.5} color={colors.sparkleAlt} />
    <Circle cx={124} cy={30} r={2.5} fill={colors.sparkleAlt} />
    <Circle cx={28} cy={114} r={3} fill={colors.sparkle} />
  </Svg>
));
NoResultsIllustration.displayName = 'NoResultsIllustration';
