import { CONFETTI_MAX_DELAY, CONFETTI_MAX_SPIN, CONFETTI_SIZE_MAX, CONFETTI_SIZE_MIN } from './constants';

/** One confetti piece's flight: where it heads (dx, dy at the end, before gravity), its look, and its start. */
export type ConfettiPiece = {
  key: string;
  /** Sideways travel, in points (negative = left). */
  dx: number;
  /** Upward launch, 0..1 of the rise. */
  lift: number;
  /** Degrees turned over the burst. */
  spin: number;
  /** Share of the burst it waits before moving (0..CONFETTI_MAX_DELAY). */
  delay: number;
  width: number;
  height: number;
  /** Round dot, or a strip. */
  round: boolean;
  color: string;
};

/**
 * `count` pieces spread evenly around the burst (so it always looks full), each with a little randomness from
 * `random` (0..1), coloured in turn from `colors`.
 */
export const makeConfettiPieces = (count: number, colors: readonly string[], random: () => number): ConfettiPiece[] =>
  Array.from({ length: count }, (_, i) => {
    // Even fan from -1 (left) to 1 (right), jittered.
    const lane = count > 1 ? (i / (count - 1)) * 2 - 1 : 0;
    const width = CONFETTI_SIZE_MIN + random() * (CONFETTI_SIZE_MAX - CONFETTI_SIZE_MIN);
    const round = i % 3 === 0;
    return {
      key: `c${i}`,
      dx: lane + (random() - 0.5) * 0.3,
      lift: 0.55 + random() * 0.45,
      spin: (random() * 2 - 1) * CONFETTI_MAX_SPIN,
      delay: random() * CONFETTI_MAX_DELAY,
      width,
      height: round ? width : width * 2,
      round,
      color: colors.length > 0 ? colors[i % colors.length] : 'transparent',
    };
  });
