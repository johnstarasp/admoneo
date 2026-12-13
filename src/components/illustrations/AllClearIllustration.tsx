import { memo } from 'react';
import Svg, { Circle, Defs, Ellipse, G, Path, Rect } from 'react-native-svg';

import {
  CAT_BOX,
  CAT_CARD,
  CAT_CARD_GRADIENT,
  CAT_EAR_ROUND,
  CAT_EARS,
  CAT_EYE_STROKE,
  CAT_EYES,
  CAT_HEAD,
  CAT_LINE,
  CAT_NOSE,
  CAT_PAW,
  CAT_PAWS,
  CAT_ROWS,
  CAT_TICK,
  CAT_TICK_STROKE,
  GRADIENT_FILL,
  GRADIENT_ID,
  ILLUSTRATION_VIEWBOX,
} from './constants';
import { GroundShadow } from './GroundShadow';
import { HeroGradient } from './HeroGradient';
import { crescentPath } from './paths';
import { Sparkle } from './Sparkle';
import type { IllustrationProps } from './types';

/** All clear: the brand cat peeking over its note, eyes closed and content, every row ticked; a calm moon and sparkles. */
export const AllClearIllustration = memo(({ colors, size }: IllustrationProps) => (
  <Svg width={size} height={size} viewBox={ILLUSTRATION_VIEWBOX}>
    <Defs>
      <HeroGradient id={GRADIENT_ID.allClear} colors={colors} span={CAT_CARD_GRADIENT} />
    </Defs>
    <GroundShadow colors={colors} />
    <G fill={colors.cat} stroke={colors.cat} strokeWidth={CAT_EAR_ROUND} strokeLinejoin="round">
      {CAT_EARS.map((d) => (
        <Path key={d} d={d} />
      ))}
    </G>
    <Ellipse cx={CAT_HEAD.cx} cy={CAT_HEAD.cy} rx={CAT_HEAD.rx} ry={CAT_HEAD.ry} fill={colors.cat} />
    {CAT_EYES.map((d, i) => (
      <Path
        key={d}
        d={d}
        fill="none"
        stroke={i === 0 ? colors.catEye : colors.amber}
        strokeWidth={CAT_EYE_STROKE}
        strokeLinecap="round"
      />
    ))}
    <Path d={CAT_NOSE} fill={colors.amber} stroke={colors.amber} strokeWidth={1} strokeLinejoin="round" />
    <Rect
      x={CAT_CARD.x}
      y={CAT_CARD.y}
      width={CAT_CARD.width}
      height={CAT_CARD.height}
      rx={CAT_CARD.r}
      fill={GRADIENT_FILL.allClear}
    />
    {CAT_PAWS.map((p) => (
      <Ellipse key={p.cx} cx={p.cx} cy={p.cy} rx={CAT_PAW.rx} ry={CAT_PAW.ry} fill={colors.cat} />
    ))}
    {CAT_ROWS.map((row) => (
      <G key={row.y}>
        <Rect x={CAT_BOX.x} y={row.y} width={CAT_BOX.size} height={CAT_BOX.size} rx={CAT_BOX.r} fill={colors.amber} />
        <Path
          d={CAT_TICK}
          transform={`translate(${CAT_BOX.x} ${row.y})`}
          fill="none"
          stroke={colors.cat}
          strokeWidth={CAT_TICK_STROKE}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Rect
          x={CAT_LINE.x}
          y={row.y + (CAT_BOX.size - CAT_LINE.height) / 2}
          width={row.lineWidth}
          height={CAT_LINE.height}
          rx={CAT_LINE.r}
          fill={colors.mark}
        />
      </G>
    ))}
    <Path d={crescentPath(124, 34)} fill={colors.moon} />
    <Sparkle x={30} y={48} r={7} color={colors.sparkle} />
    <Sparkle x={138} y={78} r={4.5} color={colors.sparkleAlt} />
    <Sparkle x={26} y={108} r={4} color={colors.sparkleAlt} />
    <Circle cx={46} cy={28} r={2.5} fill={colors.sparkleAlt} />
    <Circle cx={134} cy={118} r={3} fill={colors.sparkle} />
  </Svg>
));
AllClearIllustration.displayName = 'AllClearIllustration';
