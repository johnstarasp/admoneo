import { useCallback, useEffect, useRef, useState } from 'react';
import { useColorScheme, useWindowDimensions } from 'react-native';
import {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { brand } from '@/theme';

import { chooseLaunchExit } from './choose-launch-exit';
import { FEATHER_STEPS, LAUNCH_TIMING, PAW_BASE, POKE, STANDARD } from './constants';
import { LAUNCH_TILE_SIZE } from './geometry';
import { getHeaderMarkRect, remeasureHeaderMark, revealHeaderMark, subscribeHeaderMarkRect } from './launch-store';
import { type PokeFrame, pokeFrame, revealRadius, STILL_FRAME } from './poke-timeline';
import { waitForClock } from './wait-for-clock';
import { ringPath, screenPath } from './reveal-paths';

export type LaunchAnimationOptions = {
  /** Start once the native splash has hidden; until then the overlay just covers the screen. */
  play: boolean;
  onFinish: () => void;
  /** Whether Home is the current screen; read when the logo leaves (the route may change after launch). */
  onHome?: boolean;
};

/**
 * Timeline and animated styles of the brand launch animation (the poke). The first frame equals the native
 * splash: the same 160 pt tile centred in the window on the splash background, so the hand-off is invisible.
 * Home is already mounted beneath it, so it never delays loading.
 *
 * One clock runs on the UI thread and every layer is a pure function of it (poke-timeline.ts): the cat wakes,
 * grows, winds up and pokes the screen with a big paw; a soft ring spreads and the name rises out of the press;
 * the cat blinks, the name holds still for a second and fades, and from 3.16 s the tile glides onto the brand mark
 * in the Home header while Home opens from the poke point; at 3.81 s the header mark takes over. About 4 s in all.
 * When the app does not open on Home (a notification or alarm opens the reminder), everything instead fades out,
 * the logo lifting 12 pt (300 ms), since there is no header mark to land on.
 * Tap skips (200 ms fade); Reduce Motion is a 200 ms crossfade; a 6 s safety timeout releases the screen.
 */
export const useLaunchAnimation = ({ play, onFinish, onHome = true }: LaunchAnimationOptions) => {
  const reduceMotion = useReducedMotion();
  // The native splash follows the system appearance, not the in-app theme setting.
  const dark = useColorScheme() === 'dark';
  const splashBg = brand.splashBackground[dark ? 'dark' : 'light'];
  const { width, height } = useWindowDimensions();
  const [leaving, setLeaving] = useState(false);

  const overlay = useSharedValue(1);
  const clock = useSharedValue(0);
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

    const { exitAt } = LAUNCH_TIMING;
    remeasureHeaderMark();
    clock.set(0);
    clock.set(withTiming(POKE.total, { duration: POKE.total, easing: Easing.linear }));
    // Re-read the target just before take-off, in case Home's layout settled late (safe-area insets).
    at(exitAt - 120, remeasureHeaderMark);
    at(exitAt, () => {
      setLeaving(true);
      if (chooseLaunchExit(onHomeRef.current, getHeaderMarkRect()) === 'glide') {
        // Timed by the UI-thread clock too: if frames dropped, the tile lands later and the hand-off waits.
        const read = () => clock.value;
        waitForClock(read, LAUNCH_TIMING.landAt, LAUNCH_TIMING.landAt - exitAt, revealHeaderMark, at);
        waitForClock(read, LAUNCH_TIMING.total, LAUNCH_TIMING.total - exitAt, finish, at);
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

  // Reduce Motion: the cat awake and still, no poke.
  const still = play && reduceMotion;
  const frame = useDerivedValue(() => (still ? STILL_FRAME : pokeFrame(clock.value)));
  const rise = useDerivedValue(() => frame.value.rise);
  const blink = useDerivedValue(() => frame.value.eyes);
  const check = useDerivedValue(() => frame.value.check);
  const pawLifted = useDerivedValue((): number => (frame.value.pawLifted ? 1 : 0));
  const pawTuck = useDerivedValue(() => frame.value.tuck);

  const cx = width / 2;
  const cy = height / 2;
  const px = cx;
  const py = cy + POKE.pointY;

  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlay.value * (1 - fade.value) }));
  const tileStyle = useAnimatedStyle(() => {
    const f = frame.value;
    const q = fade.value;
    if (q > 0) return { transform: [{ translateY: f.ty - 12 * q }, { scale: f.k * (1 - 0.04 * q) }] };
    const p = f.glide;
    const t = target.value;
    if (t.width <= 0) return { opacity: 1 - p, transform: [{ translateY: f.ty }, { scale: f.k }] }; // not measured
    const dx = t.x + t.width / 2 - cx;
    const dy = t.y + t.height / 2 - cy;
    const s = f.k + (t.width / LAUNCH_TILE_SIZE - f.k) * p;
    return { transform: [{ translateX: dx * p }, { translateY: f.ty + (dy - f.ty) * p }, { scale: s }] };
  });
  const pawStyle = useAnimatedStyle(() => {
    const { paw } = frame.value;
    const r = paw.r / PAW_BASE;
    return {
      opacity: paw.r > 0 ? 1 : 0,
      transform: [
        { translateX: paw.x },
        { translateY: paw.y },
        { rotate: `${paw.rot + 90}deg` },
        { scaleX: r * paw.sx },
        { scaleY: r * paw.sy },
      ],
    };
  });
  const shadowStyle = useAnimatedStyle(() => {
    const { paw } = frame.value;
    const r = paw.r / PAW_BASE;
    return {
      opacity: 0.18 * paw.near,
      transform: [
        { translateX: paw.x + paw.r * 0.08 },
        { translateY: paw.y + paw.r * 0.14 + (1 - paw.contact) * 6 * paw.near },
        { scaleX: r * (1.02 + 0.06 * (1 - paw.contact)) },
        { scaleY: r * 0.94 },
      ],
    };
  });
  const ringProps = useAnimatedProps(() => {
    const { ring } = frame.value;
    return { r: ring.r, strokeWidth: ring.width, opacity: ring.o };
  });
  const glowProps = useAnimatedProps(() => {
    const { glow } = frame.value;
    return { r: glow.r, opacity: glow.o };
  });
  const nameStyle = useAnimatedStyle(() => ({
    opacity: frame.value.nameOpacity,
    transform: [{ translateY: frame.value.nameLift }],
  }));
  // Each updater reads the shared value itself: Reanimated subscribes only to shared values it sees in the updater's
  // closure, not inside a helper worklet, and a style it can't see moves only when React re-renders.
  const letter = (f: PokeFrame, i: number) => {
    'worklet';
    const l = f.letters[i];
    return { opacity: l.o, transform: [{ translateY: l.dy }, { scale: l.s }] };
  };
  const letterStyles = [
    useAnimatedStyle(() => letter(frame.value, 0)),
    useAnimatedStyle(() => letter(frame.value, 1)),
    useAnimatedStyle(() => letter(frame.value, 2)),
    useAnimatedStyle(() => letter(frame.value, 3)),
    useAnimatedStyle(() => letter(frame.value, 4)),
  ];

  // Home opens from the poke point: clear inside, feathered out to the radius, the splash beyond it.
  const rr = useDerivedValue(() => revealRadius(clock.value));
  const outsideProps = useAnimatedProps(() => ({ d: screenPath(width, height, px, py, rr.value) }));
  const featherAt = (r: number, i: number) => {
    'worklet';
    const step = (1 - POKE.revealFeather) / FEATHER_STEPS;
    return { d: ringPath(px, py, r * (POKE.revealFeather + step * i), r * (POKE.revealFeather + step * (i + 1))) };
  };
  const featherProps = [
    useAnimatedProps(() => featherAt(rr.value, 0)),
    useAnimatedProps(() => featherAt(rr.value, 1)),
    useAnimatedProps(() => featherAt(rr.value, 2)),
    useAnimatedProps(() => featherAt(rr.value, 3)),
  ];

  return {
    splashBg,
    dark,
    width,
    height,
    pointX: px,
    pointY: py,
    passThrough: leaving || (play && reduceMotion),
    skip,
    rise,
    blink,
    check,
    pawLifted,
    pawTuck,
    overlayStyle,
    tileStyle,
    pawStyle,
    shadowStyle,
    ringProps,
    glowProps,
    nameStyle,
    letterStyles,
    outsideProps,
    featherProps,
  };
};
