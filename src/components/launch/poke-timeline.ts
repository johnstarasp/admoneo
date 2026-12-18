import { EYES_CLOSED } from './geometry';
import { POKE } from './constants';

/**
 * The launch as a pure function of time (ms), run on the UI thread each frame. A port of the approved mock-up
 * (B smooth): soft springs, a wind-up before the reach, a damped press, one ring and the name rising out of it.
 */

const NAME_LETTERS = 5;
/** Artwork → points for the 160 pt tile (1024 units). */
const S = 160 / 1024;
/** The right card paw (artwork 610, 534 in the compact mark) from the tile centre, at scale 1. */
const SHOULDER = { x: (610 - 512) * 1.26 * S, y: ((534 - 150) * 1.26 - 512) * S };

const clamp = (v: number, a = 0, b = 1) => {
  'worklet';
  return Math.min(b, Math.max(a, v));
};
const lerp = (a: number, b: number, p: number) => {
  'worklet';
  return a + (b - a) * p;
};
const seg = (t: number, [a, b]: readonly [number, number]) => {
  'worklet';
  return clamp((t - a) / (b - a));
};
const smoothstep = (p: number) => {
  'worklet';
  return p * p * (3 - 2 * p);
};
const smoother = (p: number) => {
  'worklet';
  return p * p * p * (p * (p * 6 - 15) + 10);
};
const easeOut = (p: number) => {
  'worklet';
  return 1 - Math.pow(1 - p, 3);
};
/** A soft spring from 0 to 1: a small overshoot that settles. */
const spring = (p: number, k: number) => {
  'worklet';
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  return 1 - Math.exp(-5.5 * p) * Math.cos(k * p) * (1 - p);
};

export type PawFrame = { x: number; y: number; r: number; rot: number; sx: number; sy: number; near: number; contact: number };
export type LetterFrame = { s: number; o: number; dy: number };
export type PokeFrame = {
  rise: number;
  eyes: number;
  check: number;
  /** Tile scale (1 = 160 pt) and its centre's vertical offset. */
  k: number;
  ty: number;
  /** The right card paw is off the card (the big paw is out). */
  pawLifted: boolean;
  /** The card paw's settle after it comes back (1 = still). */
  tuck: number;
  paw: PawFrame;
  ring: { r: number; width: number; o: number };
  glow: { r: number; o: number };
  letters: LetterFrame[];
  nameOpacity: number;
  nameLift: number;
  /** 0 → 1 glide to the Home header. */
  glide: number;
};

const NO_PAW: PawFrame = { x: 0, y: 0, r: 0, rot: -90, sx: 1, sy: 1, near: 0, contact: 0 };

const blinkAt = (t: number, at: number): number => {
  'worklet';
  if (t < at) return 1;
  if (t < at + 90) return lerp(1, EYES_CLOSED, (t - at) / 90);
  return lerp(EYES_CLOSED, 1, easeOut(clamp((t - at - 90) / 150)));
};

const pawAt = (t: number, k: number, ty: number): PawFrame => {
  'worklet';
  const sh = { x: SHOULDER.x * k, y: ty + SHOULDER.y * k };
  const P = { x: 0, y: POKE.pointY };
  const R = POKE.pawRadius;
  let x = sh.x;
  let y = sh.y;
  let r: number = POKE.pawRest;
  let rot = -90;
  let sx = 1;
  let sy = 1;
  let contact = 0;
  const wind = { x: sh.x + POKE.windUpDx, y: sh.y + POKE.windUpDy };
  if (t < POKE.windUp[1]) {
    const p = smoother(seg(t, POKE.windUp));
    x = lerp(sh.x, wind.x, p);
    y = lerp(sh.y, wind.y, p);
    r = lerp(POKE.pawRest, POKE.pawWound, p);
    rot = lerp(-90, -70, p);
  } else if (t < POKE.reach[1]) {
    // A slight arc toward the viewer on the way.
    const e = smoother(seg(t, POKE.reach));
    x = lerp(wind.x, P.x, e) + Math.sin(Math.PI * e) * 18;
    y = lerp(wind.y, P.y, e) - Math.sin(Math.PI * e) * 22;
    r = lerp(POKE.pawWound, R, Math.pow(e, 1.6));
    rot = lerp(-70, -90, e);
  } else if (t < POKE.press[1]) {
    // A damped squish against the glass.
    const p = seg(t, POKE.press);
    const q = Math.exp(-4 * p) * Math.sin(p * Math.PI * 2.2);
    contact = Math.exp(-3 * p);
    x = P.x;
    y = P.y;
    r = R;
    sx = 1 + 0.07 * q;
    sy = 1 - 0.07 * q;
  } else {
    const e = smoother(seg(t, POKE.back));
    x = lerp(P.x, sh.x, e) - Math.sin(Math.PI * e) * 10;
    y = lerp(P.y, sh.y, e) - Math.sin(Math.PI * e) * 16;
    r = lerp(R, POKE.pawRest, Math.pow(e, 0.7));
  }
  const near = clamp((r - POKE.pawWound) / (R - POKE.pawWound));
  return { x, y, r, rot, sx, sy, near, contact };
};

export const pokeFrame = (t: number): PokeFrame => {
  'worklet';
  const rise = smoother(seg(t, POKE.wake));
  const opening = lerp(EYES_CLOSED, 1, smoother(seg(t, POKE.eyesOpen)));
  const k = lerp(1, POKE.grownScale, spring(seg(t, POKE.grow), 6));
  const ty = lerp(0, POKE.grownLift, smoother(seg(t, POKE.lift)));
  const pawLifted = t >= POKE.windUp[0] && t < POKE.back[1];
  const tp = seg(t, POKE.tuck);
  const tuck = t >= POKE.tuck[0] ? 1 + 0.14 * Math.exp(-3 * tp) * Math.sin(Math.PI * 2 * tp) : 1;

  const rp = seg(t, POKE.ring);
  const ringOn = rp > 0 && rp < 1;
  const fadeOut = 1 - smoothstep(rp);
  const ring = ringOn
    ? { r: lerp(POKE.pawRadius * 0.9, POKE.ringMax, smoother(rp)), width: lerp(5, 1, rp), o: 0.9 * fadeOut }
    : { r: 0, width: 0, o: 0 };
  const glow = ringOn ? { r: lerp(POKE.pawRadius * 0.8, POKE.glowMax, smoother(rp)), o: 0.6 * fadeOut } : { r: 0, o: 0 };

  const letters: LetterFrame[] = [];
  for (let i = 0; i < NAME_LETTERS; i++) {
    const start = POKE.lettersAt + i * POKE.letterStagger;
    const p = clamp((t - start) / POKE.letterIn);
    letters.push(
      t < POKE.lettersAt
        ? { s: 0.82, o: 0, dy: 10 }
        : { s: lerp(0.82, 1, spring(p, 6)), o: smoothstep(clamp(p * 1.6)), dy: 10 * (1 - smoother(p)) },
    );
  }
  const out = smoother(seg(t, POKE.nameOut));

  return {
    rise,
    eyes: t > POKE.blinkAt ? blinkAt(t, POKE.blinkAt) : opening,
    check: t < POKE.check[0] ? 0 : spring(seg(t, POKE.check), 9),
    k,
    ty,
    pawLifted,
    tuck,
    paw: pawLifted ? pawAt(t, k, ty) : NO_PAW,
    ring,
    glow,
    letters,
    nameOpacity: 1 - out,
    nameLift: -14 * out,
    glide: smoother(seg(t, POKE.exit)),
  };
};

/** How far Home has opened around the poke point (the splash is clear inside, feathered to this radius). */
export const revealRadius = (t: number): number => {
  'worklet';
  return POKE.revealMax * Math.pow(smoother(seg(t, POKE.reveal)), 1.7);
};

/** Reduce Motion: the cat awake over its ticked note, at the splash size, nothing else. */
export const STILL_FRAME: PokeFrame = { ...pokeFrame(0), rise: 1, eyes: 1, check: 1 };
