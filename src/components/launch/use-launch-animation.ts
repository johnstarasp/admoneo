import { useCallback, useEffect, useRef, useState } from 'react';
import { useColorScheme, useWindowDimensions } from 'react-native';
import {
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

import { chooseLaunchExit } from './choose-launch-exit';
import { BG_FADE_RANGE, BLINK_CLOSED, DECEL, GENTLE_SPRING, LAUNCH_TIMING, RISE_SPRING, STANDARD } from './constants';
import { LAUNCH_TILE_SIZE } from './geometry';
import { getHeaderMarkRect, remeasureHeaderMark, revealHeaderMark, subscribeHeaderMarkRect } from './launch-store';

export type LaunchAnimationOptions = {
  /** Start once the native splash has hidden; until then the overlay just covers the screen. */
  play: boolean;
  onFinish: () => void;
  /** Whether Home is the current screen; read when the logo leaves (the route may change after launch). */
  onHome?: boolean;
};

/**
 * Timeline and animated styles of the brand launch animation. The first frame equals the native splash: the same 120 pt tile centred in the
 * window (SplashScreen.storyboard centres it on the container) on the splash background, so the hand-off is
 * invisible. Home is already mounted beneath it, so it never delays loading.
 *
 * Timeline (ms): hold 0-150; the cat's head rises from its peek (spring from 150), the tick pops into the checked
 * box (300) and the cat blinks (380-530); 550-1150 the tile shrinks and glides onto the brand mark in the Home header, and the
 * background fades out over the second half of the flight; at 1150 the header mark takes over.
 * When the app does not open on Home (a notification or alarm opens the reminder), the logo instead fades
 * out lifting 12 pt with the background (550-850), since there is no header mark to land on.
 * Tap skips (200 ms fade); Reduce Motion is a 200 ms crossfade; a 4 s safety timeout releases the screen.
 */
export const useLaunchAnimation = ({ play, onFinish, onHome = true }: LaunchAnimationOptions) => {
  const reduceMotion = useReducedMotion();
  // The native splash follows the system appearance, not the in-app theme setting.
  const dark = useColorScheme() === 'dark';
  const splashBg = brand.splashBackground[dark ? 'dark' : 'light'];
  const { width, height } = useWindowDimensions();
  const [leaving, setLeaving] = useState(false);

  const overlay = useSharedValue(1);
  // The splash: the head peeks low, the box is empty, the eyes are open.
  const rise = useSharedValue(0);
  const blink = useSharedValue(1);
  const check = useSharedValue(0);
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
      rise.set(1);
      check.set(1);
      revealHeaderMark();
      overlay.set(withTiming(0, { duration: LAUNCH_TIMING.reducedFade, easing: STANDARD }));
      at(LAUNCH_TIMING.reducedFade, finish);
      return cleanup;
    }

    const { hold, checkAt, blinkAt, blinkClose, blinkOpen, exitAt } = LAUNCH_TIMING;
    remeasureHeaderMark();
    rise.set(withDelay(hold, withSpring(1, RISE_SPRING)));
    check.set(withDelay(checkAt, withSpring(1, GENTLE_SPRING)));
    blink.set(
      withDelay(
        blinkAt,
        withSequence(
          withTiming(BLINK_CLOSED, { duration: blinkClose, easing: STANDARD }),
          withTiming(1, { duration: blinkOpen, easing: DECEL }),
        ),
      ),
    );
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

  return {
    splashBg,
    dark,
    width,
    height,
    passThrough: leaving || (play && reduceMotion),
    skip,
    rise,
    blink,
    check,
    overlayStyle,
    bgStyle,
    tileStyle,
  };
};
