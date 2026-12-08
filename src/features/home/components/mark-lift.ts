export type LineMetrics = { y: number; ascender: number; capHeight: number };

/**
 * How far to move the mark (negative = up) so its centre sits on the centre of the title's capitals.
 * Row centering puts it on the middle of the line box, but the capitals sit higher than that (the box
 * keeps room for descenders), and when a long title (Greek «Υπενθυμίσεις») is shrunk to fit, its smaller
 * capitals sit lower in the same box. So this uses the laid-out line, not fixed font numbers.
 */
export const markLift = (line: LineMetrics, boxHeight: number): number => {
  const capCentre = line.y + line.ascender - line.capHeight / 2;
  return capCentre - boxHeight / 2;
};
