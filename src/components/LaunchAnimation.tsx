import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, G, LinearGradient, Mask, Path, Rect, Stop } from 'react-native-svg';

import { brand, useTheme } from '@/theme';

/**
 * Brand-mark launch animation, drawn from the same vector geometry as assets/brand/logo.svg.
 * Shown once per cold start right after the native splash hides; Home is already mounted beneath it,
 * so it never delays loading. Timeline (ms): tile does a subtle 1 -> 1.08 -> 1 pop 0-300, bell swings twice 250-790 with ripple
 * arcs, check badge pops 700-950, overlay fades 950-1200. Reduce Motion: a plain 200 ms fade.
 */

/** Same size as the native splash image (app.json expo-splash-screen imageWidth) so the hand-off matches. */
export const LAUNCH_TILE_SIZE = 120;

export const LAUNCH_TIMING = {
  swingStart: 250,
  badgeStart: 700,
  fadeStart: 950,
  total: 1200,
  reducedFade: 200,
  /** If the splash never reports hidden, stop covering the app after this long. */
  safety: 4000,
} as const;

// Geometry traced from Stitch concept A (reference pixels; see assets/brand/logo.svg), mapped onto the 1024 tile.
const BELL =
  'M387,214C306,214 241,266 241,329L240,430C238,478 216,503 197,514C181,523 186,548 210,548H564C588,548 593,523 577,514C558,503 536,478 534,430L533,329C533,266 468,214 387,214Z';
const KNOB = 'M352,225V192C352,173 368,160 387,160C406,160 422,173 422,192V225Z';
const KNOB_TOP = { x: 387, y: 165 };
const CLAPPER = 'M334,566A52,52 0 0 0 438,566Z';
/**
 * Alarm-clock bells: discs minus (dome + knob offset by EAR_GAP), via the mask below, so each ear's inner
 * edge is a concave arc following the dome and the gap is an even curved band.
 */
const EARS = [
  'M190,258A71,71 0 1 1 332,258A71,71 0 1 1 190,258Z',
  'M442,258A71,71 0 1 1 584,258A71,71 0 1 1 442,258Z',
] as const;
const EAR_GAP = 26;
const BADGE = { cx: 533, cy: 515, r: 87, gap: 18 };
const CHECK = 'M493,512L520,539L573,486';
const TILE_SCALE = 1.4047;
const TILE_ORIGIN = { x: 23, y: 22 };
const PLACE = `scale(${TILE_SCALE}) translate(${-TILE_ORIGIN.x} ${-TILE_ORIGIN.y})`;
const TILE_RADIUS = 229; // iOS-like squircle approximation on a 1024 tile

/** A reference point as a percentage of the tile, for transformOrigin. */
const pct = (v: number, o: number) => `${(((v - o) * TILE_SCALE) / 1024) * 100}%`;
const BELL_PIVOT = `${pct(KNOB_TOP.x, TILE_ORIGIN.x)} ${pct(KNOB_TOP.y, TILE_ORIGIN.y)}`;
const BADGE_PIVOT = `${pct(BADGE.cx, TILE_ORIGIN.x)} ${pct(BADGE.cy, TILE_ORIGIN.y)}`;

/** Two ripple arcs each side of the bell's crown, in tile space. */
const RIPPLES = [420, 480]
  .map((r) => {
    const at = (deg: number) => {
      const a = (deg * Math.PI) / 180;
      return `${(512 + r * Math.cos(a)).toFixed(1)},${(450 + r * Math.sin(a)).toFixed(1)}`;
    };
    return `M${at(-165)}A${r},${r} 0 0 1 ${at(-130)}M${at(-50)}A${r},${r} 0 0 1 ${at(-15)}`;
  })
  .join('');

type Props = {
  /** Start once the native splash has hidden; until then the overlay just covers the screen. */
  play: boolean;
  onFinish: () => void;
};

export function LaunchAnimation({ play, onFinish }: Props) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const [fading, setFading] = useState(false);

  // Starts identical to the native splash image (tile + bell, no badge) so the hand-off is seamless.
  const tileScale = useSharedValue(1);
  const swing = useSharedValue(0);
  const ripple = useSharedValue(0);
  // The splash has no badge; it pops in (Reduce Motion just fades the splash look away).
  const badge = useSharedValue(0);
  const overlay = useSharedValue(1);

  useEffect(() => {
    if (!play) return;
    const ease = { easing: Easing.inOut(Easing.quad) };
    if (reduceMotion) {
      overlay.value = withTiming(0, { duration: LAUNCH_TIMING.reducedFade });
    } else {
      tileScale.value = withSequence(
        withTiming(1.08, { duration: 120, easing: Easing.out(Easing.quad) }),
        withSpring(1, { damping: 12, stiffness: 180 }),
      );
      swing.value = withDelay(
        LAUNCH_TIMING.swingStart,
        withSequence(
          withTiming(12, { duration: 90, ...ease }),
          withTiming(-12, { duration: 120, ...ease }),
          withTiming(12, { duration: 120, ...ease }),
          withTiming(-12, { duration: 120, ...ease }),
          withTiming(0, { duration: 90, ...ease }),
        ),
      );
      ripple.value = withDelay(
        LAUNCH_TIMING.swingStart,
        withSequence(
          withTiming(0.9, { duration: 120 }),
          withTiming(0, { duration: 150 }),
          withTiming(0.9, { duration: 120 }),
          withTiming(0, { duration: 150 }),
        ),
      );
      badge.value = withDelay(
        LAUNCH_TIMING.badgeStart,
        withSequence(withTiming(1.15, { duration: 160 }), withSpring(1, { damping: 10, stiffness: 260 })),
      );
      overlay.value = withDelay(
        LAUNCH_TIMING.fadeStart,
        withTiming(0, { duration: LAUNCH_TIMING.total - LAUNCH_TIMING.fadeStart }),
      );
    }
  }, [play, reduceMotion, tileScale, swing, ripple, badge, overlay]);

  // Safety net: never cover the app indefinitely if `play` never arrives.
  useEffect(() => {
    if (play) return;
    const t = setTimeout(() => {
      setFading(true);
      onFinish();
    }, LAUNCH_TIMING.safety);
    return () => clearTimeout(t);
  }, [play, onFinish]);

  // JS timers own the hand-off (touch release, onFinish) so it never depends on animation callbacks.
  useEffect(() => {
    if (!play) return;
    const endAt = reduceMotion ? LAUNCH_TIMING.reducedFade : LAUNCH_TIMING.total;
    const timers = [setTimeout(onFinish, endAt)];
    if (!reduceMotion) timers.push(setTimeout(() => setFading(true), LAUNCH_TIMING.fadeStart));
    return () => timers.forEach(clearTimeout);
  }, [play, reduceMotion, onFinish]);

  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlay.value }));
  const tileStyle = useAnimatedStyle(() => ({
    transform: [{ scale: tileScale.value }],
  }));
  const bellStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${swing.value}deg` }] }));
  const rippleStyle = useAnimatedStyle(() => ({ opacity: ripple.value }));
  const badgeStyle = useAnimatedStyle(() => ({ transform: [{ scale: badge.value }] }));

  return (
    <Animated.View
      testID="launch-animation"
      pointerEvents={fading || (play && reduceMotion) ? 'none' : 'auto'}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: colors.background }, overlayStyle]}
    >
      <Animated.View style={[styles.tile, tileStyle]}>
        <Svg width="100%" height="100%" viewBox="0 0 1024 1024">
          <Defs>
            <LinearGradient id="launchBg" x1="0" y1="0" x2="1024" y2="1024" gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={brand.gradientStart} />
              <Stop offset="1" stopColor={brand.gradientEnd} />
            </LinearGradient>
          </Defs>
          <Rect width="1024" height="1024" rx={TILE_RADIUS} ry={TILE_RADIUS} fill="url(#launchBg)" />
        </Svg>
        <Animated.View style={[StyleSheet.absoluteFill, rippleStyle]}>
          <Svg width="100%" height="100%" viewBox="0 0 1024 1024">
            <Path d={RIPPLES} fill="none" stroke={brand.mark} strokeWidth={22} strokeLinecap="round" />
          </Svg>
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: BELL_PIVOT }, bellStyle]}>
          <Svg width="100%" height="100%" viewBox="0 0 1024 1024">
            <Defs>
              <Mask id="launchEarGap" maskUnits="userSpaceOnUse" x="-200" y="-200" width="1400" height="1400">
                <Rect x="-200" y="-200" width="1400" height="1400" fill={brand.mark} />
                <G fill={brand.knockout} stroke={brand.knockout} strokeWidth={EAR_GAP * 2} strokeLinejoin="round">
                  <Path d={BELL} />
                  <Path d={KNOB} />
                </G>
              </Mask>
            </Defs>
            <G transform={PLACE}>
              <G fill={brand.ear} mask="url(#launchEarGap)">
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
          <Svg width="100%" height="100%" viewBox="0 0 1024 1024">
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
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  tile: { width: LAUNCH_TILE_SIZE, height: LAUNCH_TILE_SIZE },
});
