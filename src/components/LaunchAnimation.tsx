import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, useColorScheme, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { brand } from '@/theme';

import { LAUNCH_TILE_SIZE } from './launch/geometry';
import {
  getHeaderMarkRect,
  remeasureHeaderMark,
  revealHeaderMark,
  subscribeHeaderMarkRect,
  type MarkRect,
} from './launch/launch-store';
import { LogoTile } from './launch/LogoTile';

/**
 * Brand launch animation. The first frame equals the native splash: the same 120 pt tile centred in the
 * window (SplashScreen.storyboard centres it on the container) on the splash background, so the hand-off is
 * invisible. Home is already mounted beneath it, so it never delays loading.
 *
 * Timeline (ms): hold 0-150; the bell rings (two damped swings, pivot at the knob) 150-550 while the check
 * badge pops in; 550-1150 the tile shrinks and glides onto the brand mark in the Home header, and the
 * background fades out over the second half of the flight; at 1150 the header mark takes over.
 * When the app does not open on Home (a notification or alarm opens the reminder), the logo instead fades
 * out lifting 12 pt with the background (550-850), since there is no header mark to land on.
 * Tap skips (200 ms fade); Reduce Motion is a 200 ms crossfade; a 4 s safety timeout releases the screen.
 */

export { LAUNCH_TILE_SIZE };

export const LAUNCH_TIMING = {
  hold: 150,
  badgeAt: 300,
  /** The flight starts here; touches pass through from then on. */
  exitAt: 550,
  flight: 600,
  /** The quiet fade used when not opening on Home. */
  fade: 300,
  /** The header mark fades in under the landed tile (HEADER_MARK_FADE, 150 ms) before the overlay goes. */
  landAt: 1150,
  total: 1320,
  skipFade: 200,
  reducedFade: 200,
  /** If the splash never reports hidden, stop covering the app after this long. */
  safety: 4000,
} as const;

/**
 * How the logo leaves: it glides into the Home header only when Home is the visible screen and its brand
 * mark has been measured; otherwise (e.g. opened on a reminder from a notification or alarm) it fades.
 */
export function chooseLaunchExit(onHome: boolean, mark: MarkRect): 'glide' | 'fade' {
  return onHome && mark.width > 0 && mark.height > 0 ? 'glide' : 'fade';
}

const STANDARD = Easing.bezier(0.4, 0, 0.2, 1);
const DECEL = Easing.bezier(0.2, 0, 0, 1);
const GENTLE_SPRING = { damping: 14, stiffness: 200 };
/** Flight progress over which the background fades (Home stays hidden while the tile is still big). */
const BG_FADE_RANGE = [0.55, 0.95];

type Props = {
  /** Start once the native splash has hidden; until then the overlay just covers the screen. */
  play: boolean;
  onFinish: () => void;
  /** Whether Home is the current screen; read when the logo leaves (the route may change after launch). */
  onHome?: boolean;
};

export function LaunchAnimation({ play, onFinish, onHome = true }: Props) {
  const reduceMotion = useReducedMotion();
  // The native splash follows the system appearance, not the in-app theme setting.
  const splashBg = brand.splashBackground[useColorScheme() === 'dark' ? 'dark' : 'light'];
  const { width, height } = useWindowDimensions();
  const [leaving, setLeaving] = useState(false);

  const overlay = useSharedValue(1);
  const ring = useSharedValue(0);
  const badge = useSharedValue(0); // the splash has no badge
  const flight = useSharedValue(0);
  const fade = useSharedValue(0); // 0 -> 1 progress of the quiet fade (not on Home)
  const onHomeRef = useRef(onHome);
  useEffect(() => {
    onHomeRef.current = onHome;
  }, [onHome]);
  const target = useSharedValue(getHeaderMarkRect());
  useEffect(() => subscribeHeaderMarkRect((rect) => target.set(rect)), [target]);

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const finished = useRef(false);
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    revealHeaderMark();
    onFinish();
  }, [onFinish]);

  // Starts once per mount. The cleanup clears the timers and allows a restart, so a remount (e.g. React
  // Strict Mode's mount-unmount-mount) replays the timeline instead of leaving the overlay up.
  const started = useRef(false);
  useEffect(() => {
    if (!play || started.current) return;
    started.current = true;
    const cleanup = () => {
      clearTimers();
      started.current = false;
    };
    const at = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));

    if (reduceMotion) {
      revealHeaderMark();
      overlay.set(withTiming(0, { duration: LAUNCH_TIMING.reducedFade, easing: STANDARD }));
      at(LAUNCH_TIMING.reducedFade, finish);
      return cleanup;
    }

    const { hold, badgeAt, exitAt } = LAUNCH_TIMING;
    remeasureHeaderMark();
    ring.set(
      withDelay(
        hold,
        withSequence(
          withTiming(12, { duration: 80, easing: STANDARD }),
          withTiming(-10, { duration: 110, easing: STANDARD }),
          withTiming(6, { duration: 90, easing: STANDARD }),
          withTiming(-3, { duration: 70, easing: STANDARD }),
          withTiming(0, { duration: 60, easing: DECEL }),
        ),
      ),
    );
    badge.set(withDelay(badgeAt, withSpring(1, GENTLE_SPRING)));
    // Re-read the target just before take-off, in case Home's layout settled late (safe-area insets).
    at(exitAt - 120, remeasureHeaderMark);
    at(exitAt, () => {
      setLeaving(true);
      if (chooseLaunchExit(onHomeRef.current, getHeaderMarkRect()) === 'glide') {
        flight.set(withTiming(1, { duration: LAUNCH_TIMING.flight, easing: STANDARD }));
        at(LAUNCH_TIMING.landAt - exitAt, revealHeaderMark);
        at(LAUNCH_TIMING.total - exitAt, finish);
      } else {
        fade.set(withTiming(1, { duration: LAUNCH_TIMING.fade, easing: STANDARD }));
        at(LAUNCH_TIMING.fade, finish);
      }
    });
    return cleanup;
    // Shared values are stable for the component's life; listing them would restart the timeline under
    // test mocks that recreate them on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play, reduceMotion, finish]);

  // Safety net, armed until `finish` has run: at mount (in case `play` never arrives) and again from the
  // moment it does, so the overlay can never stay up. `finish` is idempotent.
  useEffect(() => {
    const t = setTimeout(() => {
      setLeaving(true);
      finish();
    }, LAUNCH_TIMING.safety);
    return () => clearTimeout(t);
  }, [play, finish]);

  /** Tap to skip: a quick fade from wherever the animation is, with the header mark already in place. */
  const skip = () => {
    if (!play || leaving) return;
    clearTimers();
    setLeaving(true);
    revealHeaderMark();
    overlay.set(withTiming(0, { duration: LAUNCH_TIMING.skipFade, easing: STANDARD }));
    timers.current.push(setTimeout(finish, LAUNCH_TIMING.skipFade));
  };

  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlay.value }));
  const bgStyle = useAnimatedStyle(() => ({
    opacity: interpolate(flight.value, BG_FADE_RANGE, [1, 0], 'clamp') * (1 - fade.value),
  }));
  const tileStyle = useAnimatedStyle(() => {
    const q = fade.value;
    if (q > 0) {
      return { opacity: 1 - Math.min(1, q * 1.4), transform: [{ translateY: -12 * q }, { scale: 1 - 0.04 * q }] };
    }
    const p = flight.value;
    const t = target.value;
    if (t.width <= 0) return { opacity: 1 - p }; // header not measured: just fade in place
    const dx = t.x + t.width / 2 - width / 2;
    const dy = t.y + t.height / 2 - height / 2;
    const s = 1 + (t.width / LAUNCH_TILE_SIZE - 1) * p;
    return { transform: [{ translateX: dx * p }, { translateY: dy * p }, { scale: s }] };
  });

  return (
    <Animated.View
      testID="launch-animation"
      pointerEvents={leaving || (play && reduceMotion) ? 'none' : 'auto'}
      onTouchEnd={skip}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, styles.overlay, overlayStyle]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: splashBg }, bgStyle]} />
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
  tile: { position: 'absolute', width: LAUNCH_TILE_SIZE, height: LAUNCH_TILE_SIZE },
});
