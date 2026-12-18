import { Easing } from 'react-native-reanimated';

export const LAUNCH_TIMING = {
  /** The flight to the Home header starts here (POKE.exit); touches pass through from then on. */
  exitAt: 2560,
  flight: 650,
  /** The quiet fade used when not opening on Home. */
  fade: 300,
  /** The header mark fades in under the landed tile (HEADER_MARK_FADE, 150 ms) before the overlay goes. */
  landAt: 3210,
  total: 3380,
  skipFade: 200,
  reducedFade: 200,
  /** If the splash never reports hidden, stop covering the app after this long. */
  safety: 6000,
} as const;

export const STANDARD = Easing.bezier(0.4, 0, 0.2, 1);
/** The name the poke writes. The app's name: never translated. */
export const LAUNCH_NAME = 'Pawke';
/** The big paw is drawn at this radius and scaled. */
export const PAW_BASE = 100;

/**
 * The poke (0.5.0): after waking, the cat grows, reaches out with her right paw, presses it on the screen, and the
 * name rises out of the press; then the tile glides to the Home header while Home opens from the poke point.
 * Times are ms from the start of the launch (the splash frame); positions are points from the screen centre.
 */
export const POKE = {
  wake: [180, 560],
  eyesOpen: [180, 520],
  grow: [480, 1000],
  lift: [480, 960],
  /** Tile scale once grown, and how far its centre moves up. */
  grownScale: 1.55,
  grownLift: -65,
  check: [640, 1000],
  windUp: [900, 1040],
  reach: [1040, 1300],
  press: [1300, 1480],
  back: [1480, 1760],
  tuck: [1760, 2000],
  ring: [1300, 2000],
  /** The name's letters start one after another from here. */
  lettersAt: 1380,
  letterStagger: 45,
  letterIn: 420,
  /** The whole name holds still for 0.4 s (from 1980, when the last letter is in): long enough to read, not to wait. */
  nameOut: [2380, 2620],
  blinkAt: 1950,
  exit: [2560, 3210],
  reveal: [2610, 3210],
  /** The press point, below the centre, and the paw's radius there. */
  pointY: 199,
  pawRadius: 112,
  /** The paw's radius on the card, and as it winds up. */
  pawRest: 16,
  pawWound: 22,
  /** The wind-up's draw-back from the shoulder. */
  windUpDx: 26,
  windUpDy: -14,
  /** Home's opening circle reaches this radius (past every phone's corners). */
  revealMax: 1000,
  /** Inside this share of the radius Home is fully clear; out to the radius the splash fades back in. */
  revealFeather: 0.78,
  ringMax: 250,
  glowMax: 220,
  nameSize: 72,
  /** The whole timeline; the overlay goes a moment after the tile lands. */
  total: 3380,
} as const;

/** Steps of the feathered edge around the opening Home (each ring a little more opaque than the last). Each ring is
 * redrawn over the whole screen every frame, so keep it at two: four made the glide stutter. */
export const FEATHER_STEPS = 2;

/** The big paw's drawing box (it is drawn at PAW_BASE and scaled). */
export const PAW_BOX = PAW_BASE * 2.4;
/** Toe pads, left to right: x as a share of the radius; outer toes sit lower. */
export const PAW_TOES = [
  { f: -0.56, outer: true },
  { f: -0.2, outer: false },
  { f: 0.2, outer: false },
  { f: 0.56, outer: true },
] as const;
/** Line height of the name, as a share of its size. */
export const NAME_LINE = 1.25;
