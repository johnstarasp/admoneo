import { memo } from 'react';
import Svg, { Circle, Defs, G, Rect } from 'react-native-svg';

import { GRADIENT_FILL, GRADIENT_ID, ILLUSTRATION_VIEWBOX } from './constants';
import { HeroGradient } from './HeroGradient';
import { IllustrationBackdrop } from './IllustrationBackdrop';
import { Sparkle } from './Sparkle';
import type { IllustrationProps } from './types';

/** No archived notes: an empty archive box, its lid lifted. */
export const NoArchivedIllustration = memo(({ colors, size }: IllustrationProps) => (
  <Svg width={size} height={size} viewBox={ILLUSTRATION_VIEWBOX}>
    <Defs>
      <HeroGradient id={GRADIENT_ID.noArchived} colors={colors} />
    </Defs>
    <IllustrationBackdrop colors={colors} />
    <Rect x={40} y={70} width={80} height={58} rx={10} fill={colors.paper} stroke={colors.paperEdge} strokeWidth={2} />
    <Rect x={41} y={71} width={78} height={9} fill={colors.line} />
    <Rect x={66} y={92} width={28} height={9} rx={4.5} fill={colors.accentSoft} />
    <G transform="rotate(7 125 72)">
      <Rect x={34} y={54} width={92} height={18} rx={7} fill={GRADIENT_FILL.noArchived} />
      <Rect x={68} y={60} width={24} height={6} rx={3} fill={colors.mark} fillOpacity={0.55} />
    </G>
    <Sparkle x={124} y={36} r={6.5} color={colors.sparkle} />
    <Sparkle x={30} y={98} r={4.5} color={colors.sparkleAlt} />
    <Circle cx={40} cy={34} r={2.5} fill={colors.sparkleAlt} />
    <Circle cx={136} cy={104} r={3} fill={colors.sparkle} />
  </Svg>
));
NoArchivedIllustration.displayName = 'NoArchivedIllustration';
