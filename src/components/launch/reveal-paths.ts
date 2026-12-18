/** A circle as two arcs (a closed subpath); nothing when the radius is ~0. */
const circle = (cx: number, cy: number, r: number): string => {
  'worklet';
  if (r <= 0.5) return '';
  return `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`;
};

/** The screen with a round hole of radius r at (cx, cy) (draw with fillRule evenodd). */
export const screenPath = (w: number, h: number, cx: number, cy: number, r: number): string => {
  'worklet';
  return `M0 0H${w}V${h}H0Z${circle(cx, cy, r)}`;
};

/** A ring between two radii around (cx, cy) (draw with fillRule evenodd); empty while it has no width. */
export const ringPath = (cx: number, cy: number, inner: number, outer: number): string => {
  'worklet';
  if (outer <= 0.5) return 'M0 0';
  return `${circle(cx, cy, outer)}${circle(cx, cy, inner)}`;
};
