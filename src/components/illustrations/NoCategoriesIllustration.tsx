import { memo } from 'react';
import Svg, { Circle, Defs, G, Path, Rect } from 'react-native-svg';

import { GRADIENT_FILL, GRADIENT_ID, ILLUSTRATION_VIEWBOX } from './constants';
import { HeroGradient } from './HeroGradient';
import { IllustrationBackdrop } from './IllustrationBackdrop';
import { FOLDER_BACK, TAG } from './paths';
import { Sparkle } from './Sparkle';
import type { IllustrationProps } from './types';

/** No categories: an empty folder with a blank tag on it. */
export const NoCategoriesIllustration = memo(({ colors, size }: IllustrationProps) => (
  <Svg width={size} height={size} viewBox={ILLUSTRATION_VIEWBOX}>
    <Defs>
      <HeroGradient id={GRADIENT_ID.noCategories} colors={colors} />
    </Defs>
    <IllustrationBackdrop colors={colors} />
    <Path d={FOLDER_BACK} fill={colors.accentSoft} />
    <Rect x={32} y={68} width={96} height={58} rx={10} fill={colors.paper} stroke={colors.paperEdge} strokeWidth={2} />
    <Rect x={46} y={108} width={34} height={6} rx={3} fill={colors.line} />
    <G transform="translate(78 72) rotate(-20)">
      <Path d={TAG} fill={GRADIENT_FILL.noCategories} />
      <Circle cx={11} cy={13} r={3.5} fill={colors.paper} />
      <Rect x={20} y={10} width={18} height={6} rx={3} fill={colors.mark} fillOpacity={0.55} />
    </G>
    <Sparkle x={30} y={40} r={6.5} color={colors.sparkle} />
    <Sparkle x={138} y={46} r={4.5} color={colors.sparkleAlt} />
    <Circle cx={136} cy={110} r={3} fill={colors.sparkle} />
    <Circle cx={96} cy={30} r={2.5} fill={colors.sparkleAlt} />
  </Svg>
));
NoCategoriesIllustration.displayName = 'NoCategoriesIllustration';
