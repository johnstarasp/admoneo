import { Easing } from 'react-native-reanimated';

export const LAUNCH_TIMING = {
  /** The splash holds still (the cat asleep over its note) before it wakes. */
  hold: 200,
  /** The cat wakes: its eyes open while its head rises. */
  wake: 320,
  /**
   * The rest counts from the moment the cat is awake (the rise has finished on the UI thread), so a busy first
   * frame can't squeeze the cat's moment.
   */
  /** The tick pops into the box, and the tile gives a little bounce. */
  checkAt: 120,
  popUp: 110,
  /** The cat blinks once (close, then open). */
  blinkAt: 600,
  blinkClose: 90,
  blinkOpen: 150,
  /** The flight starts here; touches pass through from then on. */
  exitAt: 900,
  flight: 600,
  /** The quiet fade used when not opening on Home. */
  fade: 300,
  /** The header mark fades in under the landed tile (HEADER_MARK_FADE, 150 ms) before the overlay goes. */
  landAt: 1500,
  total: 1670,
  skipFade: 200,
  reducedFade: 200,
  /** If the splash never reports hidden, or the cat never wakes, stop covering the app after this long. */
  safety: 5000,
} as const;

export const STANDARD = Easing.bezier(0.4, 0, 0.2, 1);
export const DECEL = Easing.bezier(0.2, 0, 0, 1);
export const GENTLE_SPRING = { damping: 14, stiffness: 200 };
/** The tile's bounce when the tick pops in. */
export const POP_SCALE = 1.07;
/** Flight progress over which the background fades (Home stays hidden while the tile is still big). */
export const BG_FADE_RANGE = [0.55, 0.95];
