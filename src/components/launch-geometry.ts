/**
 * Brand-mark geometry shared by the launch animation; identical to assets/brand/logo.svg so the last
 * frame equals the app icon. Bell coordinates are Stitch concept A reference pixels, placed on the
 * 1024 tile by PLACE.
 */

export const BELL =
  'M387,214C306,214 241,266 241,329L240,430C238,478 216,503 197,514C181,523 186,548 210,548H564C588,548 593,523 577,514C558,503 536,478 534,430L533,329C533,266 468,214 387,214Z';
export const KNOB = 'M352,225V192C352,173 368,160 387,160C406,160 422,173 422,192V225Z';
export const KNOB_TOP = { x: 387, y: 165 };
export const KNOB_CENTER = { x: 387, y: 195 };
export const CLAPPER = 'M334,566A52,52 0 0 0 438,566Z';
/**
 * Alarm-clock bells: discs minus (dome + knob offset by EAR_GAP), via a mask, so each ear's inner edge
 * is a concave arc following the dome. `inner` is the point of the disc facing the dome (growth origin).
 */
export const EARS = [
  { d: 'M190,258A71,71 0 1 1 332,258A71,71 0 1 1 190,258Z', inner: { x: 323, y: 293 } },
  { d: 'M442,258A71,71 0 1 1 584,258A71,71 0 1 1 442,258Z', inner: { x: 451, y: 293 } },
] as const;
export const EAR_GAP = 26;
export const BADGE = { cx: 533, cy: 515, r: 87, gap: 18 };
export const CHECK = 'M493,512L520,539L573,486';
export const TILE_SCALE = 1.4047;
export const TILE_ORIGIN = { x: 23, y: 22 };
export const PLACE = `scale(${TILE_SCALE}) translate(${-TILE_ORIGIN.x} ${-TILE_ORIGIN.y})`;
export const TILE = 1024;
/** iOS-like squircle approximation on a 1024 tile. */
export const TILE_RADIUS = 229;
/** Draw-on stroke width: ~2.5% of the tile (tile units). */
export const OUTLINE_WIDTH = 26;
/** The same width inside the PLACE transform. */
export const OUTLINE_WIDTH_PLACED = OUTLINE_WIDTH / TILE_SCALE;

/** Tile outline, inset by half a stroke so it is not clipped; starts top-centre and runs clockwise. */
export const TILE_OUTLINE = (() => {
  const i = OUTLINE_WIDTH / 2;
  const a = i;
  const b = TILE - i;
  const r = TILE_RADIUS - i;
  return [
    `M${TILE / 2},${a}H${b - r}A${r},${r} 0 0 1 ${b},${a + r}`,
    `V${b - r}A${r},${r} 0 0 1 ${b - r},${b}`,
    `H${a + r}A${r},${r} 0 0 1 ${a},${b - r}`,
    `V${a + r}A${r},${r} 0 0 1 ${a + r},${a}Z`,
  ].join('');
})();

/** A reference point (bell space) as a percentage of the tile, for transformOrigin. */
const pct = (v: number, o: number) => `${(((v - o) * TILE_SCALE) / TILE) * 100}%`;
export const pivot = (p: { x: number; y: number }) => `${pct(p.x, TILE_ORIGIN.x)} ${pct(p.y, TILE_ORIGIN.y)}`;

type Pt = { x: number; y: number };
const dist = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);

function arcLength(from: Pt, rx: number, ry: number, large: boolean, sweep: boolean, to: Pt): number {
  const r0 = (rx + ry) / 2; // the brand paths only use circular arcs
  const d = dist(from, to);
  if (d === 0 || r0 === 0) return 0;
  const r = Math.max(r0, d / 2);
  const small = 2 * Math.asin(Math.min(1, d / (2 * r)));
  const theta = large ? 2 * Math.PI - small : small;
  void sweep; // the swept direction does not change the length
  return r * theta;
}

function cubicLength(p0: Pt, p1: Pt, p2: Pt, p3: Pt, steps = 32): number {
  let len = 0;
  let prev = p0;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const pt = {
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    };
    len += dist(prev, pt);
    prev = pt;
  }
  return len;
}

/**
 * Length of an SVG path using absolute M/L/H/V/C/A/Z commands (all the brand geometry uses), for the
 * draw-on dash. Computed once at module load; react-native-svg has no synchronous getTotalLength.
 */
export function pathLength(d: string): number {
  const tokens = d.match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  let i = 0;
  const num = () => Number(tokens[i++]);
  let cur: Pt = { x: 0, y: 0 };
  let start: Pt = cur;
  let cmd = '';
  let len = 0;
  while (i < tokens.length) {
    if (/^[A-Za-z]$/.test(tokens[i])) cmd = tokens[i++];
    switch (cmd) {
      case 'M':
        cur = { x: num(), y: num() };
        start = cur;
        cmd = 'L'; // implicit lineto for further pairs
        break;
      case 'L': {
        const p = { x: num(), y: num() };
        len += dist(cur, p);
        cur = p;
        break;
      }
      case 'H': {
        const p = { x: num(), y: cur.y };
        len += dist(cur, p);
        cur = p;
        break;
      }
      case 'V': {
        const p = { x: cur.x, y: num() };
        len += dist(cur, p);
        cur = p;
        break;
      }
      case 'C': {
        const p1 = { x: num(), y: num() };
        const p2 = { x: num(), y: num() };
        const p3 = { x: num(), y: num() };
        len += cubicLength(cur, p1, p2, p3);
        cur = p3;
        break;
      }
      case 'A': {
        const rx = num();
        const ry = num();
        num(); // x-axis rotation
        const large = num() === 1;
        const sweep = num() === 1;
        const p = { x: num(), y: num() };
        len += arcLength(cur, rx, ry, large, sweep, p);
        cur = p;
        break;
      }
      case 'Z':
        len += dist(cur, start);
        cur = start;
        cmd = ''; // Z takes no arguments
        break;
      default:
        throw new Error(`Unsupported path command '${cmd}' (absolute M/L/H/V/C/A/Z only)`);
    }
  }
  return len;
}
