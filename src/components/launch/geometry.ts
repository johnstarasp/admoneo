/**
 * Brand-mark geometry (logo D: a cat peeking over a note), shared by LogoTile (launch animation, Home header mark)
 * and scripts/brand/render-brand.mts (every app icon, the splash image and assets/brand/*.svg).
 * Shapes are in artwork space; FULL_PLACE and MARK_PLACE put them on the 1024 tile.
 */

export const TILE = 1024;
/** Corner radius on the 1024 tile (matches the splash PNG). */
export const TILE_RADIUS = 229;

/** Ears: rounded by a stroke of EAR_ROUND in the ear colour. */
export const EARS = ['M334,420 L350,208 L474,290 Z', 'M690,420 L674,208 L550,290 Z'] as const;
export const EAR_ROUND = 30;
export const HEAD = { cx: 512, cy: 452, rx: 228, ry: 184 } as const;
/** Odd eyes: the left one periwinkle, the right one amber, both with a slit pupil. */
export const EYE_LINE_Y = 430;
export const EYE = { rx: 40, ry: 30 } as const;
export const PUPIL = { rx: 8, ry: 23 } as const;
export const EYE_XS = [436, 588] as const;
export const NOSE = 'M498,492 L526,492 L512,508 Z';
export const NOSE_ROUND = 8;
export const PAWS = [
  { cx: 414, cy: 534 },
  { cx: 610, cy: 534 },
] as const;
export const PAW = { rx: 60, ry: 38 } as const;

/** Full artwork (app icons): a card with two rows, the first one checked. */
export const FULL_PLACE = 'translate(512 512) scale(1.1) translate(-512 -521)';
export const FULL_CARD = { x: 222, y: 528, width: 580, height: 318, r: 56 } as const;
export const FULL_ROWS = [
  { box: { x: 296, y: 622 }, line: { x: 386, y: 639, width: 300 }, checked: true },
  { box: { x: 296, y: 722 }, line: { x: 386, y: 739, width: 210 }, checked: false },
] as const;
export const FULL_BOX = { size: 60, r: 16 } as const;
export const FULL_LINE = { height: 26, r: 13 } as const;
export const FULL_TICK = 'M310,652 L323,665 L343,640';
export const FULL_TICK_WIDTH = 10;

/** Compact mark (in-app, 20-120 pt): the head scaled up, the card running off the tile, one checked row. */
export const MARK_SCALE = 1.26;
export const MARK_ORIGIN_Y = 150;
export const MARK_PLACE = `translate(512 0) scale(${MARK_SCALE}) translate(-512 -${MARK_ORIGIN_Y})`;
export const MARK_CARD = { x: 182, y: 560, width: 660, height: 400, r: 64 } as const;
export const MARK_BOX = { x: 282, y: 656, size: 76, r: 20 } as const;
export const MARK_LINE = { x: 392, y: 680, width: 330, height: 30, r: 15 } as const;
export const MARK_TICK = 'M300,694 L316,710 L342,679';
export const MARK_TICK_WIDTH = 13;
/** How far (artwork units) the head sits lower while peeking, in the splash and the launch's first frame. */
export const RISE_DROP = 60;
/** Eye openness while asleep (the splash) and at the bottom of a blink. */
export const EYES_CLOSED = 0.1;

/** An artwork-space point of the compact mark as a percentage of the tile, for transformOrigin. */
const markPct = (x: number, y: number) =>
  `${((512 + (x - 512) * MARK_SCALE) / TILE) * 100}% ${(((y - MARK_ORIGIN_Y) * MARK_SCALE) / TILE) * 100}%`;
export const EYES_PIVOT = markPct(512, EYE_LINE_Y);
export const RIGHT_PAW_PIVOT = markPct(PAWS[1].cx, PAWS[1].cy);
export const TICK_PIVOT = markPct(MARK_BOX.x + MARK_BOX.size / 2, MARK_BOX.y + MARK_BOX.size / 2);
/** RISE_DROP as a share of the tile: a lowered head sits `(1 - rise) * RISE_SHARE * size` points down. */
export const RISE_SHARE = (RISE_DROP * MARK_SCALE) / TILE;

/** Launch tile size in points: the native splash image width (app.json expo-splash-screen imageWidth). */
export const LAUNCH_TILE_SIZE = 160;
/** The brand mark beside the Home title, where the launch tile lands. */
export const HEADER_MARK_SIZE = 28;
/** The header mark fades in over this long when the launch tile hands off to it (ms). */
export const HEADER_MARK_FADE = 150;
