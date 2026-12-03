import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, useColorScheme, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { brand } from '@/theme';

import { TILE, TILE_RADIUS } from './launch/geometry';
import { headerMarkTarget, revealHeaderMark } from './launch/launch-store';
import { LogoTile } from './launch/LogoTile';
import { getLaunchVariant, type LaunchVariant } from './launch/variant';

/**
 * Brand launch animation (prototype with three variants, picked at build time by
 * EXPO_PUBLIC_LAUNCH_VARIANT). The first frame equals the native splash: the same 120 pt tile, centred
 * in the window (SplashScreen.storyboard centres it on the container), on the splash background, so the
 * hand-off is invisible. Home is already mounted beneath it, so it never delays loading.
 *
 * All variants: hold 150 ms, one soft bell ring (±8°, pivot at the knob) with the check badge popping in,
 * then the exit:
 * - A, logo reveal: the background becomes a window in the tile's shape that grows to uncover Home while
 *   the tile fades (~1.3 s).
 * - B, hand-off: the tile shrinks and glides onto the brand mark in the Home header while the background
 *   fades; the header mark then stays (~1.2 s).
 * - C, quiet fade: the tile fades lifting 12 pt to 0.96, the background fades, Home rises 8 pt (~1.0 s).
 * Tap skips (200 ms fade); Reduce Motion is a 200 ms crossfade; a 4 s safety timeout releases the screen.
 */

/** Same size as the native splash image (app.json expo-splash-screen imageWidth). */
export const LAUNCH_TILE_SIZE = 120;
/** How far Home starts below its resting place in variant C. */
export const CONTENT_RISE = 8;

export const LAUNCH_TIMING = {
  hold: 150,
  badgeAt: 300,
  /** The exit starts here; touches pass through from then on. */
  exitAt: 550,
  total: { A: 1300, B: 1200, C: 1000 } satisfies Record<LaunchVariant, number>,
  /** Variant B: the header mark takes over once the flying tile has landed. */
  landAt: 1150,
  skipFade: 200,
  reducedFade: 200,
  /** If the splash never reports hidden, stop covering the app after this long. */
  safety: 4000,
} as const;

const STANDARD = Easing.bezier(0.4, 0, 0.2, 1);
const DECEL = Easing.bezier(0.2, 0, 0, 1);
/** Slow start, fast middle, long settle: emphasized accelerate into decelerate. */
const EMPHASIZED = Easing.bezier(0.5, 0, 0.15, 1);
const GENTLE_SPRING = { damping: 14, stiffness: 200 };

const TILE_RADIUS_PT = (TILE_RADIUS / TILE) * LAUNCH_TILE_SIZE;
/** Distance from the tile centre to its rounded corner along the diagonal, at scale 1. */
const TILE_DIAGONAL_REACH = (LAUNCH_TILE_SIZE / 2 - TILE_RADIUS_PT) * Math.SQRT2 + TILE_RADIUS_PT;

type Props = {
  /** Start once the native splash has hidden; until then the overlay just covers the screen. */
  play: boolean;
  onFinish: () => void;
  variant?: LaunchVariant;
  /** Variant C: Home's vertical offset (starts at CONTENT_RISE, animated to 0). */
  contentShift?: SharedValue<number>;
};

export function LaunchAnimation({ play, onFinish, variant = getLaunchVariant(), contentShift }: Props) {
  const reduceMotion = useReducedMotion();
  const splashBg = brand.splashBackground[useColorScheme() === 'dark' ? 'dark' : 'light'];
  const { width, height } = useWindowDimensions();
  const [leaving, setLeaving] = useState(false);

  const overlay = useSharedValue(1);
  const bg = useSharedValue(1);
  const ring = useSharedValue(0);
  const badge = useSharedValue(0); // the splash has no badge
  const exit = useSharedValue(0); // 0 -> 1 progress of the variant's exit move
  const dip = useSharedValue(1); // variant A anticipation
  const tileFade = useSharedValue(1);

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const finished = useRef(false);
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    onFinish();
  }, [onFinish]);

  // Runs once: the timeline must not restart if a dependency identity changes mid-animation.
  const started = useRef(false);
  useEffect(() => () => clearTimers(), []);
  useEffect(() => {
    if (!play || started.current) return;
    started.current = true;
    const at = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));

    if (reduceMotion) {
      revealHeaderMark();
      if (contentShift) contentShift.set(0);
      overlay.set(withTiming(0, { duration: LAUNCH_TIMING.reducedFade, easing: STANDARD }));
      at(LAUNCH_TIMING.reducedFade, finish);
      return;
    }

    const { hold, badgeAt, exitAt } = LAUNCH_TIMING;
    ring.set(
      withDelay(
        hold,
        withSequence(
          withTiming(8, { duration: 100, easing: STANDARD }),
          withTiming(-6, { duration: 140, easing: STANDARD }),
          withTiming(0, { duration: 110, easing: DECEL }),
        ),
      ),
    );
    badge.set(withDelay(badgeAt, withSpring(1, GENTLE_SPRING)));

    if (variant === 'A') {
      dip.set(withDelay(exitAt, withTiming(0.94, { duration: 120, easing: STANDARD })));
      exit.set(withDelay(exitAt + 120, withTiming(1, { duration: 560, easing: EMPHASIZED })));
      tileFade.set(withDelay(exitAt + 120, withTiming(0, { duration: 300, easing: STANDARD })));
    } else if (variant === 'B') {
      exit.set(withDelay(exitAt, withTiming(1, { duration: 600, easing: STANDARD })));
      bg.set(withDelay(exitAt + 50, withTiming(0, { duration: 400, easing: STANDARD })));
      at(LAUNCH_TIMING.landAt, revealHeaderMark);
    } else {
      exit.set(withDelay(exitAt, withTiming(1, { duration: 250, easing: STANDARD })));
      bg.set(withDelay(exitAt + 50, withTiming(0, { duration: 350, easing: STANDARD })));
      if (contentShift) contentShift.set(withDelay(exitAt + 50, withTiming(0, { duration: 400, easing: DECEL })));
    }
    at(exitAt, () => setLeaving(true));
    at(LAUNCH_TIMING.total[variant], finish);
  }, [play, reduceMotion, variant, contentShift, finish, overlay, bg, ring, badge, exit, dip, tileFade]);

  // Safety net: never cover the app indefinitely if `play` never arrives.
  useEffect(() => {
    if (play) return;
    const t = setTimeout(() => {
      setLeaving(true);
      revealHeaderMark();
      if (contentShift) contentShift.set(0);
      finish();
    }, LAUNCH_TIMING.safety);
    return () => clearTimeout(t);
  }, [play, finish, contentShift]);

  /** Tap to skip: a quick fade from wherever the animation is. */
  const skip = () => {
    if (!play || leaving) return;
    clearTimers();
    setLeaving(true);
    revealHeaderMark();
    if (contentShift) contentShift.set(withTiming(0, { duration: LAUNCH_TIMING.skipFade, easing: DECEL }));
    overlay.set(withTiming(0, { duration: LAUNCH_TIMING.skipFade, easing: STANDARD }));
    timers.current.push(setTimeout(finish, LAUNCH_TIMING.skipFade));
  };

  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlay.value }));
  const bgStyle = useAnimatedStyle(() => ({ opacity: bg.value }));
  // Variant A: the window just clears the screen corners at the end of the grow.
  const holeMax = (Math.hypot(width, height) / 2 / TILE_DIAGONAL_REACH) * 1.05;
  const holeStyle = useAnimatedStyle(() => ({
    transform: [{ scale: dip.value * (1 + (holeMax - 1) * exit.value) }],
  }));
  const tileStyle = useAnimatedStyle(() => {
    const p = exit.value;
    if (variant === 'A') {
      return { opacity: tileFade.value, transform: [{ scale: dip.value * (1 + (holeMax - 1) * p) }] };
    }
    if (variant === 'B') {
      const t = headerMarkTarget.value;
      if (t.width <= 0) return { opacity: 1 - p }; // header not measured: just fade
      const dx = t.x + t.width / 2 - width / 2;
      const dy = t.y + t.height / 2 - height / 2;
      const s = 1 + (t.width / LAUNCH_TILE_SIZE - 1) * p;
      return { transform: [{ translateX: dx * p }, { translateY: dy * p }, { scale: s }] };
    }
    return { opacity: 1 - p, transform: [{ translateY: -12 * p }, { scale: 1 - 0.04 * p }] };
  });

  // Variant A: a frame of splash colour around a tile-shaped window. Uniform border + radius stays a
  // Core Animation border on iOS, so it scales crisply.
  const frame = Math.ceil(Math.hypot(width, height));
  const holeSize = LAUNCH_TILE_SIZE + frame * 2;

  return (
    <Animated.View
      testID="launch-animation"
      pointerEvents={leaving || (play && reduceMotion) ? 'none' : 'auto'}
      onTouchEnd={skip}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, styles.overlay, overlayStyle]}
    >
      {variant === 'A' ? (
        <Animated.View
          style={[
            styles.hole,
            {
              width: holeSize,
              height: holeSize,
              left: (width - holeSize) / 2,
              top: (height - holeSize) / 2,
              borderWidth: frame,
              borderRadius: TILE_RADIUS_PT + frame,
              borderColor: splashBg,
            },
            holeStyle,
          ]}
        />
      ) : (
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: splashBg }, bgStyle]} />
      )}
      <Animated.View
        style={[
          styles.tile,
          { left: (width - LAUNCH_TILE_SIZE) / 2, top: (height - LAUNCH_TILE_SIZE) / 2 },
          tileStyle,
        ]}
      >
        <LogoTile size={LAUNCH_TILE_SIZE} ring={ring} badge={badge} idPrefix="launch" />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { zIndex: 1000 },
  hole: { position: 'absolute' },
  tile: { position: 'absolute', width: LAUNCH_TILE_SIZE, height: LAUNCH_TILE_SIZE },
});
