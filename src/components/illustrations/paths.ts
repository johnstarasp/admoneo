/** Path data for the empty-state illustrations, in the 160 × 160 box (constants.ts ILLUSTRATION_VIEWBOX). */

/** A soft four-point sparkle of radius `r` centred on (x, y). */
export const sparklePath = (x: number, y: number, r: number): string =>
  `M${x},${y - r}Q${x},${y} ${x + r},${y}Q${x},${y} ${x},${y + r}Q${x},${y} ${x - r},${y}Q${x},${y} ${x},${y - r}Z`;

/** A crescent moon centred near (x, y), outer radius 11, opening to the top right. */
export const crescentPath = (x: number, y: number): string =>
  `M${x + 3},${y - 10.6}A11,11 0 1 0 ${x + 10.6},${y + 3}A8.6,8.6 0 0 1 ${x + 3},${y - 10.6}Z`;

/** The pencil, drawn upright with its top centred on the origin and its tip down, then turned into place. */
export const PENCIL_WOOD = 'M-7,62H7L0,78Z';
export const PENCIL_POINT = 'M-2.9,71.4H2.9L0,78Z';

/** The magnifier's glint, inside the lens. */
export const LENS_GLINT = 'M93,95A13,13 0 0 1 103,85';

/** The folder: its back with the tab, then the front pocket. */
export const FOLDER_BACK = 'M32,56Q32,46 42,46H60Q65,46 68,51L71,56H118Q128,56 128,66V116Q128,126 118,126H42Q32,126 32,116Z';
/** A price tag pointing left, 46 × 26, its origin at the top-left of its box. */
export const TAG = 'M13,0H40Q46,0 46,6V20Q46,26 40,26H13Q10,26 8,24L1.5,16Q-0.5,13 1.5,10L8,2Q10,0 13,0Z';

/** The calendar page's coloured header band (rounded top corners). */
export const CALENDAR_HEADER = 'M34,52Q34,40 46,40H96Q108,40 108,52V60H34Z';

/** The clock's hands, from the centre (108, 104). */
export const CLOCK_HANDS = 'M108,93V104L116,109';
