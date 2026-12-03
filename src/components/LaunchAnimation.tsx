import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, useColorScheme, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, G, LinearGradient, Mask, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { brand } from '@/theme';

import {
  BADGE,
  BELL,
  CHECK,
  CLAPPER,
  EAR_GAP,
  EARS,
  KNOB,
  KNOB_CENTER,
  KNOB_TOP,
  OUTLINE_WIDTH,
  OUTLINE_WIDTH_PLACED,
  PLACE,
  pathLength,
  pivot,
  TILE,
  TILE_OUTLINE,
  TILE_RADIUS,
} from './launch-geometry';

/**
 * Draw-on brand-mark launch animation, built from the same geometry as assets/brand/logo.svg so its last
 * frame is the app icon. The native splash is a plain background of the same colour, so it starts from an
 * empty screen. Home is already mounted beneath it: it never delays loading. Tap anywhere to skip.
 *
 * Timeline (ms from play): 150-1050 tile + bell outlines draw on; 700-1100 tile gradient wipes in
 * diagonally and the bell fills; 900-1150 outlines fade; 1000-1300 ears grow, knob pops; 1250-1550 badge
 * appears, check draws (1350-1550); 1550-1850 one bell swing with a soft halo; 1850-2250 overlay scales
 * up slightly and fades. Reduce Motion: the finished logo for 300 ms, then a 200 ms fade.
 */

export const LAUNCH_TILE_SIZE = 128;

export const LAUNCH_TIMING = {
  drawStart: 150,
  drawEnd: 1050,
  fillStart: 700,
  fillEnd: 1100,
  strokeFadeStart: 900,
  strokeFadeEnd: 1150,
  earsStart: 1000,
  earsEnd: 1300,
  badgeStart: 1250,
  checkStart: 1350,
  badgeEnd: 1550,
  swingStart: 1550,
  fadeStart: 1850,
  total: 2250,
  /** Tap to skip: jump to a fade of this length. */
  skipFade: 200,
  /** Reduce Motion: hold the finished logo, then fade. */
  reducedHold: 300,
  reducedFade: 200,
  /** If the splash never reports hidden, stop covering the app after this long. */
  safety: 4000,
} as const;

const T = LAUNCH_TIMING;
/** Material emphasized-decelerate, for strokes drawing on and shapes arriving. */
const DRAW = Easing.bezier(0.2, 0, 0, 1);
/** Material standard, for fades and the swing. */
const STANDARD = Easing.bezier(0.4, 0, 0.2, 1);
const GLOW_MAX = 0.35;
const SWING_DEG = 8;

// Dash lengths, computed once (plus a hair so round caps never leave a seam).
const LEN = {
  tile: pathLength(TILE_OUTLINE) + 2,
  bell: pathLength(BELL) + 2,
  knob: pathLength(KNOB) + 2,
  clapper: pathLength(CLAPPER) + 2,
  check: pathLength(CHECK) + 2,
};

const BELL_PIVOT = pivot(KNOB_TOP);
const KNOB_PIVOT = pivot(KNOB_CENTER);
const BADGE_PIVOT = pivot({ x: BADGE.cx, y: BADGE.cy });
/** The tile wipe: a background-coloured square, rotated 45°, slides off along the diagonal. */
const COVER = LAUNCH_TILE_SIZE * 3;
const WIPE_FROM = LAUNCH_TILE_SIZE * (1.5 / Math.SQRT2 - 0.5);
const TILE_CORNER = (TILE_RADIUS / TILE) * LAUNCH_TILE_SIZE;

const AnimatedPath = Animated.createAnimatedComponent(Path);

const timing = (to: number, start: number, end: number, easing = DRAW) =>
  withDelay(start, withTiming(to, { duration: end - start, easing }));

/** Animated dash props for a path of length `len` drawn by `progress`, faded by `alpha`. */
function useDrawProps(progress: SharedValue<number>, len: number, alpha?: SharedValue<number>) {
  return useAnimatedProps(() => ({
    strokeDashoffset: len * (1 - progress.value),
    // Hidden until it starts, so a round cap never shows as a dot at the start point.
    strokeOpacity: progress.value > 0.001 ? (alpha ? alpha.value : 1) : 0,
  }));
}

type Props = {
  /** Start once the native splash has hidden; until then the overlay is the same plain background. */
  play: boolean;
  onFinish: () => void;
};

export function LaunchAnimation({ play, onFinish }: Props) {
  // The native splash follows the system appearance, not the in-app theme preference.
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const background = brand.launchBackground[scheme];
  const outline = brand.launchOutline[scheme];
  const reduceMotion = useReducedMotion();
  const [fading, setFading] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const finished = useRef(false);

  const draw = useSharedValue(0);
  const strokeAlpha = useSharedValue(1);
  const wipe = useSharedValue(0);
  const fill = useSharedValue(0);
  const ears = useSharedValue(0);
  const knob = useSharedValue(1);
  const badge = useSharedValue(0);
  const check = useSharedValue(0);
  const swing = useSharedValue(0);
  const glow = useSharedValue(0);
  const overlay = useSharedValue(1);

  const onFinishRef = useRef(onFinish);
  useEffect(() => {
    onFinishRef.current = onFinish;
  });
  /** Stable, and calls onFinish at most once. */
  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    onFinishRef.current();
  }, []);

  useEffect(() => {
    if (!play) return;
    if (reduceMotion) {
      for (const v of [draw, wipe, fill, ears, badge, check]) v.value = 1;
      strokeAlpha.value = 0;
      overlay.value = withDelay(T.reducedHold, withTiming(0, { duration: T.reducedFade, easing: STANDARD }));
    } else {
      draw.value = timing(1, T.drawStart, T.drawEnd);
      wipe.value = timing(1, T.fillStart, T.fillEnd);
      fill.value = timing(1, T.fillStart, T.fillEnd, STANDARD);
      strokeAlpha.value = timing(0, T.strokeFadeStart, T.strokeFadeEnd, STANDARD);
      ears.value = timing(1, T.earsStart, T.earsEnd);
      knob.value = withDelay(
        T.earsStart,
        withSequence(
          withTiming(1.06, { duration: 120, easing: DRAW }),
          withTiming(1, { duration: T.earsEnd - T.earsStart - 120, easing: STANDARD }),
        ),
      );
      badge.value = timing(1, T.badgeStart, T.badgeEnd);
      check.value = timing(1, T.checkStart, T.badgeEnd);
      swing.value = withDelay(
        T.swingStart,
        withSequence(
          withTiming(SWING_DEG, { duration: 90, easing: STANDARD }),
          withTiming(-SWING_DEG, { duration: 120, easing: STANDARD }),
          withTiming(0, { duration: 90, easing: STANDARD }),
        ),
      );
      glow.value = withDelay(
        T.swingStart,
        withSequence(
          withTiming(GLOW_MAX, { duration: 150, easing: STANDARD }),
          withTiming(0, { duration: 150, easing: STANDARD }),
        ),
      );
      overlay.value = timing(0, T.fadeStart, T.total, STANDARD);
    }
  }, [play, reduceMotion, draw, strokeAlpha, wipe, fill, ears, knob, badge, check, swing, glow, overlay]);

  // JS timers own the hand-off (touch release, onFinish) so it never depends on animation callbacks.
  useEffect(() => {
    if (!play) return;
    timers.current = reduceMotion
      ? [setTimeout(finish, T.reducedHold + T.reducedFade)]
      : [setTimeout(() => setFading(true), T.fadeStart), setTimeout(finish, T.total)];
    return () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
  }, [play, reduceMotion, finish]);

  // Safety net: never cover the app indefinitely if `play` never arrives.
  useEffect(() => {
    if (play) return;
    const t = setTimeout(() => {
      setFading(true);
      finish();
    }, T.safety);
    return () => clearTimeout(t);
  }, [play, finish]);

  /** Tap anywhere: skip straight to a short fade. */
  const skip = () => {
    if (fading || finished.current) return;
    timers.current.forEach(clearTimeout);
    setFading(true);
    cancelAnimation(overlay);
    overlay.set(withTiming(0, { duration: T.skipFade, easing: STANDARD }));
    timers.current = [setTimeout(finish, T.skipFade)];
  };

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlay.value,
    // Grows 1 -> 1.04 while it fades out.
    transform: [{ scale: 1 + 0.04 * (1 - overlay.value) }],
  }));
  const coverStyle = useAnimatedStyle(() => {
    const d = WIPE_FROM + LAUNCH_TILE_SIZE * wipe.value;
    return { transform: [{ translateX: d }, { translateY: d }, { rotate: '45deg' }] };
  });
  const fillStyle = useAnimatedStyle(() => ({ opacity: fill.value }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));
  const swingStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${swing.value}deg` }] }));
  const earStyle = useAnimatedStyle(() => ({ opacity: ears.value, transform: [{ scale: 0.6 + 0.4 * ears.value }] }));
  const knobStyle = useAnimatedStyle(() => ({ transform: [{ scale: knob.value }] }));
  const badgeStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, badge.value * 1.6),
    transform: [{ scale: 0.85 + 0.15 * badge.value }],
  }));

  const tileOutline = useDrawProps(draw, LEN.tile, strokeAlpha);
  const bellOutline = useDrawProps(draw, LEN.bell, strokeAlpha);
  const knobOutline = useDrawProps(draw, LEN.knob, strokeAlpha);
  const clapperOutline = useDrawProps(draw, LEN.clapper, strokeAlpha);
  const checkDraw = useDrawProps(check, LEN.check);

  const outlineProps = {
    fill: 'none',
    stroke: outline,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  } as const;

  return (
    <Animated.View
      testID="launch-animation"
      pointerEvents={fading || (play && reduceMotion) ? 'none' : 'auto'}
      onTouchEnd={skip}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: background }, overlayStyle]}
    >
      <View style={styles.tile}>
        <Animated.View style={[styles.glow, glowStyle]}>
          <Svg width="100%" height="100%" viewBox="0 0 100 100">
            <Defs>
              <RadialGradient id="launchGlow" cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
                <Stop offset="0.4" stopColor={brand.launchGlow} stopOpacity={1} />
                <Stop offset="1" stopColor={brand.launchGlow} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx="50" cy="50" r="50" fill="url(#launchGlow)" />
          </Svg>
        </Animated.View>

        {/* Gradient tile, revealed by the cover sliding off along the diagonal. */}
        <View style={styles.tileClip}>
          <Svg width="100%" height="100%" viewBox={`0 0 ${TILE} ${TILE}`}>
            <Defs>
              <LinearGradient id="launchBg" x1="0" y1="0" x2={TILE} y2={TILE} gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor={brand.gradientStart} />
                <Stop offset="1" stopColor={brand.gradientEnd} />
              </LinearGradient>
            </Defs>
            <Rect width={TILE} height={TILE} rx={TILE_RADIUS} ry={TILE_RADIUS} fill="url(#launchBg)" />
          </Svg>
          <Animated.View style={[styles.cover, { backgroundColor: background }, coverStyle]} />
        </View>

        <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 ${TILE} ${TILE}`}>
          <AnimatedPath
            d={TILE_OUTLINE}
            {...outlineProps}
            strokeWidth={OUTLINE_WIDTH}
            strokeDasharray={[LEN.tile, LEN.tile]}
            animatedProps={tileOutline}
          />
        </Svg>

        <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: BELL_PIVOT }, swingStyle]}>
          {EARS.map((ear, i) => (
            <Animated.View
              key={ear.d}
              style={[StyleSheet.absoluteFill, { transformOrigin: pivot(ear.inner) }, earStyle]}
            >
              <Svg width="100%" height="100%" viewBox={`0 0 ${TILE} ${TILE}`}>
                <Defs>
                  <Mask id={`launchEarGap${i}`} maskUnits="userSpaceOnUse" x="-200" y="-200" width="1400" height="1400">
                    <Rect x="-200" y="-200" width="1400" height="1400" fill={brand.mark} />
                    <G fill={brand.knockout} stroke={brand.knockout} strokeWidth={EAR_GAP * 2} strokeLinejoin="round">
                      <Path d={BELL} />
                      <Path d={KNOB} />
                    </G>
                  </Mask>
                </Defs>
                <G transform={PLACE}>
                  <Path d={ear.d} fill={brand.ear} mask={`url(#launchEarGap${i})`} />
                </G>
              </Svg>
            </Animated.View>
          ))}

          <Animated.View style={[StyleSheet.absoluteFill, fillStyle]}>
            <Svg width="100%" height="100%" viewBox={`0 0 ${TILE} ${TILE}`}>
              <G transform={PLACE} fill={brand.mark}>
                <Path d={BELL} />
                <Path d={CLAPPER} />
              </G>
            </Svg>
          </Animated.View>
          <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 ${TILE} ${TILE}`}>
            <G transform={PLACE}>
              <AnimatedPath
                d={BELL}
                {...outlineProps}
                strokeWidth={OUTLINE_WIDTH_PLACED}
                strokeDasharray={[LEN.bell, LEN.bell]}
                animatedProps={bellOutline}
              />
              <AnimatedPath
                d={CLAPPER}
                {...outlineProps}
                strokeWidth={OUTLINE_WIDTH_PLACED}
                strokeDasharray={[LEN.clapper, LEN.clapper]}
                animatedProps={clapperOutline}
              />
            </G>
          </Svg>

          <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: KNOB_PIVOT }, knobStyle]}>
            <Animated.View style={[StyleSheet.absoluteFill, fillStyle]}>
              <Svg width="100%" height="100%" viewBox={`0 0 ${TILE} ${TILE}`}>
                <G transform={PLACE}>
                  <Path d={KNOB} fill={brand.mark} />
                </G>
              </Svg>
            </Animated.View>
            <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 ${TILE} ${TILE}`}>
              <G transform={PLACE}>
                <AnimatedPath
                  d={KNOB}
                  {...outlineProps}
                  strokeWidth={OUTLINE_WIDTH_PLACED}
                  strokeDasharray={[LEN.knob, LEN.knob]}
                  animatedProps={knobOutline}
                />
              </G>
            </Svg>
          </Animated.View>
        </Animated.View>

        <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: BADGE_PIVOT }, badgeStyle]}>
          <Svg width="100%" height="100%" viewBox={`0 0 ${TILE} ${TILE}`}>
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
              <AnimatedPath
                d={CHECK}
                fill="none"
                stroke={brand.check}
                strokeWidth={20}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={[LEN.check, LEN.check]}
                animatedProps={checkDraw}
              />
            </G>
          </Svg>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  tile: { width: LAUNCH_TILE_SIZE, height: LAUNCH_TILE_SIZE },
  tileClip: { ...StyleSheet.absoluteFill, overflow: 'hidden', borderRadius: TILE_CORNER },
  cover: {
    position: 'absolute',
    width: COVER,
    height: COVER,
    left: (LAUNCH_TILE_SIZE - COVER) / 2,
    top: (LAUNCH_TILE_SIZE - COVER) / 2,
  },
  glow: {
    position: 'absolute',
    left: -LAUNCH_TILE_SIZE * 0.45,
    top: -LAUNCH_TILE_SIZE * 0.45,
    width: LAUNCH_TILE_SIZE * 1.9,
    height: LAUNCH_TILE_SIZE * 1.9,
  },
});
