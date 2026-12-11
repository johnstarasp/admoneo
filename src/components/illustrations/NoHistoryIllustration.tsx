import { memo } from 'react';
import Svg, { Circle, Defs, Path, Rect } from 'react-native-svg';

import { CALENDAR_CELL_XS, CALENDAR_CELL_YS, GRADIENT_FILL, GRADIENT_ID, ILLUSTRATION_VIEWBOX } from './constants';
import { HeroGradient } from './HeroGradient';
import { IllustrationBackdrop } from './IllustrationBackdrop';
import { CALENDAR_HEADER, CLOCK_HANDS } from './paths';
import { Sparkle } from './Sparkle';
import type { IllustrationProps } from './types';

/** No history: a calendar page with a clock in front of it. */
export const NoHistoryIllustration = memo(({ colors, size }: IllustrationProps) => (
  <Svg width={size} height={size} viewBox={ILLUSTRATION_VIEWBOX}>
    <Defs>
      <HeroGradient id={GRADIENT_ID.noHistory} colors={colors} />
    </Defs>
    <IllustrationBackdrop colors={colors} />
    <Rect x={34} y={40} width={74} height={82} rx={12} fill={colors.paper} stroke={colors.paperEdge} strokeWidth={2} />
    <Path d={CALENDAR_HEADER} fill={GRADIENT_FILL.noHistory} />
    <Rect x={50} y={32} width={7} height={16} rx={3.5} fill={colors.accent} />
    <Rect x={85} y={32} width={7} height={16} rx={3.5} fill={colors.accent} />
    {CALENDAR_CELL_YS.map((y, row) =>
      CALENDAR_CELL_XS.map((x, col) => (
        <Rect
          key={`${x}-${y}`}
          x={x}
          y={y}
          width={9}
          height={8}
          rx={2.5}
          fill={row === 1 && col === 1 ? colors.accentSoft : colors.line}
        />
      )),
    )}
    <Circle cx={108} cy={104} r={28} fill={colors.disc} />
    <Circle cx={108} cy={104} r={22} fill={colors.paper} stroke={GRADIENT_FILL.noHistory} strokeWidth={6} />
    <Path d={CLOCK_HANDS} fill="none" stroke={colors.accent} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
    <Circle cx={108} cy={104} r={3} fill={colors.accent} />
    <Sparkle x={130} y={44} r={6.5} color={colors.sparkle} />
    <Sparkle x={26} y={100} r={4.5} color={colors.sparkleAlt} />
    <Circle cx={118} cy={28} r={2.5} fill={colors.sparkleAlt} />
    <Circle cx={30} cy={36} r={3} fill={colors.sparkle} />
  </Svg>
));
NoHistoryIllustration.displayName = 'NoHistoryIllustration';
