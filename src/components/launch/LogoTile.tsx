import { memo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, LinearGradient, Mask, Path, Rect, Stop } from 'react-native-svg';

import { brand } from '@/theme';

import {
  BADGE,
  BADGE_PIVOT,
  BELL,
  BELL_PIVOT,
  CHECK,
  CLAPPER,
  EAR_GAP,
  EARS,
  KNOB,
  PLACE,
  TILE,
  TILE_RADIUS,
} from './geometry';

type Props = {
  size: number;
  /** Bell rotation in degrees (pivot at the knob). Omit for a still bell. */
  ring?: SharedValue<number>;
  /** Check badge scale (0 = hidden, as in the splash). Omit for a fully shown badge. */
  badge?: SharedValue<number>;
  /** Unique per mounted instance: SVG ids can collide across instances. */
  idPrefix: string;
  style?: StyleProp<ViewStyle>;
};

/** The app-icon tile (gradient, bell, ears, check badge) drawn from assets/brand/logo.svg geometry. */
export const LogoTile = memo(({ size, ring, badge, idPrefix, style }: Props) => {
  const bellStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${ring ? ring.value : 0}deg` }] }));
  const badgeStyle = useAnimatedStyle(() => ({ transform: [{ scale: badge ? badge.value : 1 }] }));
  const bg = `${idPrefix}Bg`;
  const gap = `${idPrefix}EarGap`;
  const viewBox = `0 0 ${TILE} ${TILE}`;
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width="100%" height="100%" viewBox={viewBox}>
        <Defs>
          <LinearGradient id={bg} x1="0" y1="0" x2={TILE} y2={TILE} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={brand.gradientStart} />
            <Stop offset="1" stopColor={brand.gradientEnd} />
          </LinearGradient>
        </Defs>
        <Rect width={TILE} height={TILE} rx={TILE_RADIUS} ry={TILE_RADIUS} fill={`url(#${bg})`} />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: BELL_PIVOT }, bellStyle]}>
        <Svg width="100%" height="100%" viewBox={viewBox}>
          <Defs>
            <Mask id={gap} maskUnits="userSpaceOnUse" x="-200" y="-200" width="1400" height="1400">
              <Rect x="-200" y="-200" width="1400" height="1400" fill={brand.mark} />
              <G fill={brand.knockout} stroke={brand.knockout} strokeWidth={EAR_GAP * 2} strokeLinejoin="round">
                <Path d={BELL} />
                <Path d={KNOB} />
              </G>
            </Mask>
          </Defs>
          <G transform={PLACE}>
            <G fill={brand.ear} mask={`url(#${gap})`}>
              {EARS.map((d) => (
                <Path key={d} d={d} />
              ))}
            </G>
            <G fill={brand.mark}>
              <Path d={BELL} />
              <Path d={KNOB} />
              <Path d={CLAPPER} />
            </G>
          </G>
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: BADGE_PIVOT }, badgeStyle]}>
        <Svg width="100%" height="100%" viewBox={viewBox}>
          <G transform={PLACE}>
            {/* The ring stands in for the icon's cut-out, since the bell moves under the badge. */}
            <Circle
              cx={BADGE.cx}
              cy={BADGE.cy}
              r={BADGE.r + BADGE.gap / 2}
              fill={brand.badge}
              stroke={brand.gradientEnd}
              strokeWidth={BADGE.gap}
            />
            <Path
              d={CHECK}
              fill="none"
              stroke={brand.check}
              strokeWidth={20}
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
