import { CONFETTI_COUNT, CONFETTI_MAX_DELAY, CONFETTI_SIZE_MAX, CONFETTI_SIZE_MIN } from '../constants';
import { makeConfettiPieces } from '../confetti';

describe('makeConfettiPieces', () => {
  const colors = ['colour-111111', 'colour-222222', 'colour-333333'];

  it('makes at most 40 pieces, each with a unique key', () => {
    expect(CONFETTI_COUNT).toBeLessThanOrEqual(40);
    const pieces = makeConfettiPieces(CONFETTI_COUNT, colors, Math.random);
    expect(pieces).toHaveLength(CONFETTI_COUNT);
    expect(new Set(pieces.map((p) => p.key)).size).toBe(CONFETTI_COUNT);
  });

  it('fans out to both sides and uses the given colours in turn', () => {
    const pieces = makeConfettiPieces(9, colors, () => 0.5);
    expect(pieces[0].dx).toBeLessThan(0);
    expect(pieces[8].dx).toBeGreaterThan(0);
    expect(pieces.map((p) => p.color).slice(0, 4)).toEqual([...colors, colors[0]]);
  });

  it('keeps sizes and delays in range', () => {
    for (const r of [0, 0.999]) {
      for (const p of makeConfettiPieces(6, colors, () => r)) {
        expect(p.width).toBeGreaterThanOrEqual(CONFETTI_SIZE_MIN);
        expect(p.width).toBeLessThanOrEqual(CONFETTI_SIZE_MAX);
        expect(p.delay).toBeGreaterThanOrEqual(0);
        expect(p.delay).toBeLessThanOrEqual(CONFETTI_MAX_DELAY);
      }
    }
  });
});
