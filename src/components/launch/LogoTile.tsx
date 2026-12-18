import { memo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, Ellipse, G, Path, Rect } from 'react-native-svg';

import { brand } from '@/theme';

import {
  EAR_ROUND,
  EARS,
  EYE,
  EYE_LINE_Y,
  EYE_XS,
  EYES_PIVOT,
  HEAD,
  MARK_BOX,
  MARK_CARD,
  MARK_LINE,
  MARK_PLACE,
  MARK_TICK,
  MARK_TICK_WIDTH,
  NOSE,
  NOSE_ROUND,
  PAW,
  PAWS,
  PUPIL,
  RIGHT_PAW_PIVOT,
  RISE_SHARE,
  TICK_PIVOT,
  TILE,
  TILE_RADIUS,
} from './geometry';

type Props = {
  size: number;
  /** The dark tile (deep purple, darker cat). */
  dark?: boolean;
  /** 0 = the head peeks low (the splash), 1 = risen. Omit for a still, risen cat. */
  rise?: SharedValue<number>;
  /** Eye openness, 1 = open, near 0 = closed. Omit for open eyes. */
  blink?: SharedValue<number>;
  /** Tick scale in the checked box (0 = empty, as in the splash). Omit for a ticked box. */
  check?: SharedValue<number>;
  /** The right card paw is off the card (1) while the big paw is out. Omit for a paw on the card. */
  pawLifted?: SharedValue<number>;
  /** The right card paw's settle after it comes back: x scale (y by its inverse). */
  pawTuck?: SharedValue<number>;
  /** Unique per mounted instance: SVG ids can collide across instances. */
  idPrefix: string;
  style?: StyleProp<ViewStyle>;
};

const VIEW_BOX = `0 0 ${TILE} ${TILE}`;

/**
 * The compact brand mark (logo D): a cat peeking over a note, on a rounded tile, drawn from geometry.ts like
 * assets/brand/logo-mark.svg and the splash image. The head, the eyes and the tick are separate layers so the launch
 * animation can raise the head, blink and pop the tick.
 */
export const LogoTile = memo(({ size, dark = false, rise, blink, check, pawLifted, pawTuck, idPrefix, style }: Props) => {
  const ink = dark ? brand.darkInk : brand.ink;
  const headStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - (rise ? rise.value : 1)) * RISE_SHARE * size }],
  }));
  const eyesStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - (rise ? rise.value : 1)) * RISE_SHARE * size }, { scaleY: blink ? blink.value : 1 }],
  }));
  const tickStyle = useAnimatedStyle(() => ({ transform: [{ scale: check ? check.value : 1 }] }));
  const pawStyle = useAnimatedStyle(() => {
    const tuck = pawTuck ? pawTuck.value : 1;
    return { opacity: pawLifted && pawLifted.value > 0 ? 0 : 1, transform: [{ scaleX: tuck }, { scaleY: 1 / tuck }] };
  });
  // The right card paw gets its own layer only when the launch moves it.
  const movingPaw = pawLifted !== undefined || pawTuck !== undefined;
  const cardPaws = movingPaw ? PAWS.slice(0, 1) : PAWS;
  const clip = `${idPrefix}Tile`;
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width="100%" height="100%" viewBox={VIEW_BOX}>
        <Rect width={TILE} height={TILE} rx={TILE_RADIUS} ry={TILE_RADIUS} fill={dark ? brand.darkTile : brand.cream} />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, headStyle]}>
        <Svg width="100%" height="100%" viewBox={VIEW_BOX}>
          <G transform={MARK_PLACE}>
            <G fill={ink} stroke={ink} strokeWidth={EAR_ROUND} strokeLinejoin="round">
              {EARS.map((d) => (
                <Path key={d} d={d} />
              ))}
            </G>
            <Ellipse cx={HEAD.cx} cy={HEAD.cy} rx={HEAD.rx} ry={HEAD.ry} fill={ink} />
            <Path d={NOSE} fill={brand.amber} stroke={brand.amber} strokeWidth={NOSE_ROUND} strokeLinejoin="round" />
          </G>
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: EYES_PIVOT }, eyesStyle]}>
        <Svg width="100%" height="100%" viewBox={VIEW_BOX}>
          <G transform={MARK_PLACE}>
            {EYE_XS.map((cx, i) => (
              <G key={cx}>
                <Ellipse cx={cx} cy={EYE_LINE_Y} rx={EYE.rx} ry={EYE.ry} fill={i === 0 ? brand.peri : brand.amber} />
                <Ellipse cx={cx} cy={EYE_LINE_Y} rx={PUPIL.rx} ry={PUPIL.ry} fill={ink} />
              </G>
            ))}
          </G>
        </Svg>
      </Animated.View>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox={VIEW_BOX}>
        <Defs>
          <ClipPath id={clip}>
            <Rect width={TILE} height={TILE} rx={TILE_RADIUS} ry={TILE_RADIUS} />
          </ClipPath>
        </Defs>
        <G clipPath={`url(#${clip})`}>
          <G transform={MARK_PLACE}>
            <Rect
              x={MARK_CARD.x}
              y={MARK_CARD.y}
              width={MARK_CARD.width}
              height={MARK_CARD.height}
              rx={MARK_CARD.r}
              fill={dark ? brand.darkCard : brand.peri}
            />
            {cardPaws.map((p) => (
              <Ellipse key={p.cx} cx={p.cx} cy={p.cy} rx={PAW.rx} ry={PAW.ry} fill={ink} />
            ))}
            <Rect
              x={MARK_BOX.x}
              y={MARK_BOX.y}
              width={MARK_BOX.size}
              height={MARK_BOX.size}
              rx={MARK_BOX.r}
              fill={brand.amber}
            />
            <Rect
              x={MARK_LINE.x}
              y={MARK_LINE.y}
              width={MARK_LINE.width}
              height={MARK_LINE.height}
              rx={MARK_LINE.r}
              fill={brand.cream}
            />
          </G>
        </G>
      </Svg>
      {movingPaw ? (
        <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: RIGHT_PAW_PIVOT }, pawStyle]}>
          <Svg width="100%" height="100%" viewBox={VIEW_BOX}>
            <G transform={MARK_PLACE}>
              <Ellipse cx={PAWS[1].cx} cy={PAWS[1].cy} rx={PAW.rx} ry={PAW.ry} fill={ink} />
            </G>
          </Svg>
        </Animated.View>
      ) : null}
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: TICK_PIVOT }, tickStyle]}>
        <Svg width="100%" height="100%" viewBox={VIEW_BOX}>
          <G transform={MARK_PLACE}>
            <Path
              d={MARK_TICK}
              fill="none"
              stroke={ink}
              strokeWidth={MARK_TICK_WIDTH}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </G>
        </Svg>
      </Animated.View>
    </View>
  );
});
LogoTile.displayName = 'LogoTile';
