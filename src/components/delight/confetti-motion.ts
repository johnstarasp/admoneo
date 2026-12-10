import type { ConfettiPiece } from './confetti';
import { CONFETTI_FADE_FROM, CONFETTI_GRAVITY, CONFETTI_RISE, CONFETTI_SPREAD } from './constants';

/** Where a piece is at burst progress `t` (0..1): offset from the burst's centre, turn and opacity. */
export const confettiFrame = (piece: ConfettiPiece, t: number) => {
  'worklet';
  // Hidden before the burst starts and once it is over.
  if (t <= 0 || t >= 1) return { x: 0, y: 0, rotate: 0, opacity: 0 };
  const local = Math.min(1, Math.max(0, (t - piece.delay) / (1 - piece.delay)));
  // Launches fast and slows (ease out) sideways; up, then gravity brings it down.
  const out = 1 - (1 - local) * (1 - local);
  const x = piece.dx * CONFETTI_SPREAD * out;
  const y = -piece.lift * CONFETTI_RISE * local + CONFETTI_GRAVITY * local * local;
  const opacity = local < CONFETTI_FADE_FROM ? 1 : (1 - local) / (1 - CONFETTI_FADE_FROM);
  return { x, y, rotate: piece.spin * local, opacity };
};
