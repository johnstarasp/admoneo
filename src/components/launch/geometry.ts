/**
 * Brand-mark geometry shared by the launch animation and the header mark; identical to
 * assets/brand/logo.svg (and the native splash image). Bell coordinates are Stitch concept A reference
 * pixels, placed on the 1024 tile by PLACE.
 */

export const BELL =
  'M387,214C306,214 241,266 241,329L240,430C238,478 216,503 197,514C181,523 186,548 210,548H564C588,548 593,523 577,514C558,503 536,478 534,430L533,329C533,266 468,214 387,214Z';
export const KNOB = 'M352,225V192C352,173 368,160 387,160C406,160 422,173 422,192V225Z';
export const KNOB_TOP = { x: 387, y: 165 };
export const CLAPPER = 'M334,566A52,52 0 0 0 438,566Z';
/** Alarm-clock bells: discs minus (dome + knob offset by EAR_GAP), via a mask. */
export const EARS = [
  'M190,258A71,71 0 1 1 332,258A71,71 0 1 1 190,258Z',
  'M442,258A71,71 0 1 1 584,258A71,71 0 1 1 442,258Z',
] as const;
export const EAR_GAP = 26;
export const BADGE = { cx: 533, cy: 515, r: 87, gap: 18 };
export const CHECK = 'M493,512L520,539L573,486';
export const TILE = 1024;
export const TILE_SCALE = 1.4047;
export const TILE_ORIGIN = { x: 23, y: 22 };
export const PLACE = `scale(${TILE_SCALE}) translate(${-TILE_ORIGIN.x} ${-TILE_ORIGIN.y})`;
/** Corner radius on the 1024 tile (matches the splash PNG). */
export const TILE_RADIUS = 229;

/** A reference point (bell space) as a percentage of the tile, for transformOrigin. */
const pct = (v: number, o: number) => `${(((v - o) * TILE_SCALE) / TILE) * 100}%`;
export const pivot = (p: { x: number; y: number }) => `${pct(p.x, TILE_ORIGIN.x)} ${pct(p.y, TILE_ORIGIN.y)}`;
export const BELL_PIVOT = pivot(KNOB_TOP);
export const BADGE_PIVOT = pivot({ x: BADGE.cx, y: BADGE.cy });

/** Launch tile size in points: the native splash image width (app.json expo-splash-screen imageWidth). */
export const LAUNCH_TILE_SIZE = 120;
/** The brand mark beside the Home title, where the launch tile lands. */
export const HEADER_MARK_SIZE = 28;
/** The header mark fades in over this long when the launch tile hands off to it (ms). */
export const HEADER_MARK_FADE = 150;
