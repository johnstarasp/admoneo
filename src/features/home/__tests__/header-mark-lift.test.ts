import { markLift } from '../components/HomeHeader';

describe('markLift', () => {
  it('lifts the mark onto the centre of full-size capitals (English title)', () => {
    // 41 pt line box, baseline at 34 (ascender), caps 24 high: cap centre 22 vs box centre 20.5.
    expect(markLift({ y: 0, ascender: 34, capHeight: 24 }, 41)).toBeCloseTo(1.5);
    // Taller ascender pushes the caps down relative to the box; smaller one lifts them.
    expect(markLift({ y: 0, ascender: 31, capHeight: 24 }, 41)).toBeCloseTo(-1.5);
  });

  it('follows smaller capitals of a shrunk-to-fit title down instead of using fixed numbers', () => {
    const full = markLift({ y: 0, ascender: 31, capHeight: 24 }, 41);
    const shrunk = markLift({ y: 2, ascender: 31, capHeight: 21 }, 41);
    expect(shrunk).toBeGreaterThan(full);
  });
});
