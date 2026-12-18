import { POKE } from '../launch/constants';
import { pokeFrame, revealRadius } from '../launch/poke-timeline';

describe('pokeFrame (the launch: the cat wakes, grows and pokes the screen, the name appears)', () => {
  it('starts as the native splash: asleep, empty box, the tile at its splash size and place', () => {
    const f = pokeFrame(0);
    expect(f.rise).toBe(0);
    expect(f.eyes).toBeCloseTo(0.1);
    expect(f.check).toBe(0);
    expect(f.k).toBe(1);
    expect(f.ty).toBe(0);
    expect(f.paw.r).toBe(0);
    expect(f.pawLifted).toBe(false);
  });

  it('is awake and grown before the poke, settled a little higher', () => {
    const f = pokeFrame(POKE.grow[1]);
    expect(f.rise).toBe(1);
    expect(f.eyes).toBe(1);
    expect(f.k).toBeCloseTo(POKE.grownScale, 1);
    expect(f.ty).toBeCloseTo(POKE.grownLift, 0);
  });

  it('presses the big paw on the screen at the poke point, with the card paw lifted', () => {
    const f = pokeFrame(POKE.reach[1]);
    expect(f.pawLifted).toBe(true);
    expect(f.paw.r).toBeCloseTo(POKE.pawRadius);
    expect(f.paw.x).toBeCloseTo(0);
    expect(f.paw.y).toBeCloseTo(POKE.pointY);
  });

  it('puts the paw back on the card and lets it settle', () => {
    expect(pokeFrame(POKE.back[1]).pawLifted).toBe(false);
    expect(pokeFrame(POKE.back[1] + 600).tuck).toBeCloseTo(1, 2);
  });

  it('shows every letter of the name after the press, then fades it before Home opens', () => {
    const shown = pokeFrame(POKE.nameOut[0] - 1);
    expect(shown.letters.every((l) => l.o > 0.99)).toBe(true);
    expect(shown.nameOpacity).toBe(1);
    expect(pokeFrame(POKE.nameOut[1]).nameOpacity).toBe(0);
    expect(pokeFrame(POKE.press[0] - 1).letters.every((l) => l.o === 0)).toBe(true);
  });

  it('holds the whole name still just long enough to read it (0.3–0.5 s), then moves on', () => {
    const allIn = POKE.lettersAt + 4 * POKE.letterStagger + POKE.letterIn;
    expect(POKE.nameOut[0] - allIn).toBeGreaterThanOrEqual(300);
    expect(POKE.nameOut[0] - allIn).toBeLessThanOrEqual(500);
    for (let t = allIn; t < POKE.nameOut[0]; t += 50) {
      const f = pokeFrame(t);
      expect(f.nameOpacity).toBe(1);
      expect(f.glide).toBe(0);
      f.letters.forEach((l) => expect(l.o).toBe(1));
    }
  });

  it('glides to the header between exit and landing', () => {
    expect(pokeFrame(POKE.exit[0]).glide).toBe(0);
    expect(pokeFrame(POKE.exit[1]).glide).toBe(1);
  });
});

describe('revealRadius', () => {
  it('opens Home from nothing to past the screen corners', () => {
    expect(revealRadius(POKE.reveal[0])).toBe(0);
    expect(revealRadius(POKE.reveal[1])).toBeGreaterThanOrEqual(POKE.revealMax);
  });
});
