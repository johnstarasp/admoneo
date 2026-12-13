import { Easing } from 'react-native-reanimated';

export const LAUNCH_TIMING = {
  hold: 100,
  /** The tick pops into the checked box. */
  checkAt: 260,
  /** The cat blinks once (close, then open). */
  blinkAt: 340,
  blinkClose: 60,
  blinkOpen: 90,
  /** The flight starts here; touches pass through from then on. */
  exitAt: 600,
  flight: 600,
  /** The quiet fade used when not opening on Home. */
  fade: 300,
  /** The header mark fades in under the landed tile (HEADER_MARK_FADE, 150 ms) before the overlay goes. */
  landAt: 1200,
  total: 1370,
  skipFade: 200,
  reducedFade: 200,
  /** If the splash never reports hidden, stop covering the app after this long. */
  safety: 4000,
} as const;

export const STANDARD = Easing.bezier(0.4, 0, 0.2, 1);
export const DECEL = Easing.bezier(0.2, 0, 0, 1);
export const GENTLE_SPRING = { damping: 14, stiffness: 200 };
/** The head rising from its peek: quick, with a little overshoot. */
export const RISE_SPRING = { damping: 11, stiffness: 220 };
/** Eye openness at the bottom of the blink. */
export const BLINK_CLOSED = 0.1;
/** Flight progress over which the background fades (Home stays hidden while the tile is still big). */
export const BG_FADE_RANGE = [0.55, 0.95];
