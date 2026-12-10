import { Easing } from 'react-native-reanimated';

import type { ColorRole } from '@/theme';

/** The check, drawn as one stroke in a 24 × 24 box. */
export const CHECK_VIEWBOX = '0 0 24 24';
export const CHECK_PATH = 'M6.5 12.5 L10.5 16.5 L17.5 8.5';
/** The stroke's length (5.7 + 10.6, rounded up): the dash that hides it, then draws it in. */
export const CHECK_PATH_LENGTH = 17;
/** The stroke's width in the 24-unit box. */
export const CHECK_STROKE_WIDTH = 2.8;

/** The check draws itself in this long, easing out. */
export const CHECK_DRAW_MS = 220;
export const CHECK_DRAW_EASING = Easing.out(Easing.cubic);
/** After a Done tap the data changes this long later, as the check finishes (owner: at most ~300 ms). */
export const COMPLETE_COMMIT_MS = 280;
/** Once the check is drawn the row fades and shrinks a little before it moves. */
export const ROW_LEAVE_MS = 120;
export const ROW_LEAVE_SCALE = 0.97;
/** After the data change the row fades back in at its new place (time for the list to update first). */
export const ROW_ARRIVE_DELAY_MS = 150;
export const ROW_ARRIVE_MS = 250;
/** The circle's tap pop. */
export const CHECK_POP_SCALE = 1.2;

/** Confetti: at most 40 pieces (owner), transforms and opacity only. */
export const CONFETTI_COUNT = 36;
export const CONFETTI_MS = 1200;
/** How far the pieces fly out sideways and up, and how far gravity pulls them back down, in points. */
export const CONFETTI_SPREAD = 170;
export const CONFETTI_RISE = 260;
export const CONFETTI_GRAVITY = 420;
/** Pieces start up to this share of the burst late, so they do not all move as one. */
export const CONFETTI_MAX_DELAY = 0.15;
/** A piece is this many points wide; strips are twice as tall as wide. */
export const CONFETTI_SIZE_MIN = 6;
export const CONFETTI_SIZE_MAX = 10;
/** Each piece turns up to this many degrees over the burst. */
export const CONFETTI_MAX_SPIN = 540;
/** The last share of a piece's flight fades it out. */
export const CONFETTI_FADE_FROM = 0.7;
/** The app's palette, from the theme. */
export const CONFETTI_COLOR_ROLES: readonly ColorRole[] = ['tint', 'done', 'repeat', 'heroBackground', 'notification'];

/** Empty-state illustrations float up this far and breathe this much, over this long each way. */
export const FLOAT_DISTANCE = 6;
export const FLOAT_BREATHE_SCALE = 1.04;
export const FLOAT_HALF_CYCLE_MS = 2400;
export const FLOAT_EASING = Easing.inOut(Easing.sin);

/** A success pulse grows this much and settles back. */
export const PULSE_SCALE = 1.06;
export const PULSE_MS = 160;

/** The round illustration on the Notes and History empty states, and its icon, in points. */
export const EMPTY_ILLUSTRATION_SIZE = 64;
export const EMPTY_ILLUSTRATION_ICON = 28;
