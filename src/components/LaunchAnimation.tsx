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
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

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

// Geometry in "mark space" (see assets/brand/logo.svg); the mark is centred on the 1024 tile at ICON_SCALE.
const ICON_SCALE = 1.15;
const CENTER = { x: 507, y: 477 };
const BELL =
  'M480,282C400,282 354,340 352,428L344,540C342,578 322,602 296,620C274,634 282,662 308,662H652C678,662 686,634 664,620C638,602 618,578 616,540L608,428C606,340 560,282 480,282Z';
const KNOB = { cx: 480, cy: 252, r: 30 };
const CLAPPER = 'M432,684A48,48 0 0 0 528,684Z';
/** Alarm-clock bell caps: half-discs, flat side toward the bell, tilted ~30 deg out, clear of the dome. */
const EARS = ['M350.3,324.8A33,33 0 0 1 405.0,287.8Z', 'M555.0,287.8A33,33 0 0 1 609.7,324.8Z'] as const;
const BADGE = { cx: 650, cy: 606, r: 92, gap: 20 };
const CHECK = 'M610,608L638,636L690,582';
const PLACE = `translate(512 512) scale(${ICON_SCALE}) translate(${-CENTER.x} ${-CENTER.y})`;
const TILE_RADIUS = 229; // iOS-like squircle approximation on a 1024 tile

/** A mark-space point as a percentage of the tile, for transformOrigin. */
const pct = (v: number, c: number) => `${((512 + ICON_SCALE * (v - c)) / 1024) * 100}%`;
const BELL_PIVOT = `${pct(KNOB.cx, CENTER.x)} ${pct(KNOB.cy, CENTER.y)}`;
const BADGE_PIVOT = `${pct(BADGE.cx, CENTER.x)} ${pct(BADGE.cy, CENTER.y)}`;

/** Two ripple arcs each side of the bell's crown, in tile space. */
const RIPPLES = [380, 440]
  .map((r) => {
    const at = (deg: number) => {
      const a = (deg * Math.PI) / 180;
      return `${(512 + r * Math.cos(a)).toFixed(1)},${(470 + r * Math.sin(a)).toFixed(1)}`;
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
            <G transform={PLACE}>
              <G fill={brand.mark}>
                {EARS.map((d) => (
                  <Path key={d} d={d} />
                ))}
              </G>
              <G fill={brand.mark}>
                <Path d={BELL} />
                <Circle cx={KNOB.cx} cy={KNOB.cy} r={KNOB.r} />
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
                fill={brand.mark}
                stroke={brand.gradientEnd}
                strokeWidth={BADGE.gap}
              />
              <Path
                d={CHECK}
                fill="none"
                stroke={brand.check}
                strokeWidth={26}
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
