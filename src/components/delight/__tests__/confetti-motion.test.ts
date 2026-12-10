import type { ConfettiPiece } from '../confetti';
import { confettiFrame } from '../confetti-motion';

const piece: ConfettiPiece = {
  key: 'c0',
  dx: 1,
  lift: 1,
  spin: 360,
  delay: 0,
  width: 8,
  height: 16,
  round: false,
  color: 'colour-000',
};

describe('confettiFrame', () => {
  it('is hidden before the burst and once it is over', () => {
    expect(confettiFrame(piece, 0).opacity).toBe(0);
    expect(confettiFrame(piece, 1).opacity).toBe(0);
  });

  it('flies out and up first, then gravity brings it down, and it fades at the end', () => {
    const early = confettiFrame(piece, 0.2);
    const late = confettiFrame(piece, 0.95);
    expect(early.x).toBeGreaterThan(0);
    expect(early.y).toBeLessThan(0);
    expect(late.y).toBeGreaterThan(early.y);
    expect(early.opacity).toBe(1);
    expect(late.opacity).toBeLessThan(1);
    expect(late.rotate).toBeGreaterThan(early.rotate);
  });

  it('waits out its delay at the origin', () => {
    const f = confettiFrame({ ...piece, delay: 0.1 }, 0.05);
    expect(f.x).toBe(0);
    expect(f.y).toBeCloseTo(0);
  });
});
