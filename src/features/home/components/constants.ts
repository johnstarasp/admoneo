import { TEXT_SCALE_CAPS } from '@/theme/useTextScale';

/** Home header buttons (History, Settings) are 44 pt round at the default text size. */
export const BUTTON_SIZE = 44;
/** The round buttons grow less than their icon (Icon): enough to keep a margin around it. */
export const BUTTON_SCALE_CAP = 1.4;

/**
 * Before the title's first text layout: the lift that centres the mark on the full-size English title
 * (Manrope ExtraBold 34/41: cap centre 2.25 pt above the line-box centre = 0.08 × the 28 pt mark).
 */
export const MARK_CAP_LIFT = 0.08;

/** The large title grows with Dynamic Type only up to this factor; it then shrinks to fit (long Greek word). */
export const TITLE_MAX_SCALE = TEXT_SCALE_CAPS.largeTitle;


/**
 * The diagnostics consent card's texts grow only this far at large text sizes (instead of 2×): a one-time ask stays
 * short, so Home's own content (All clear, Next up) still starts on the first screen of an iPhone SE.
 */
export const CONSENT_TEXT_SCALE_CAP_LARGE = 1.5;
/** At large text its two answers share one row; a long label wraps to this many lines, then shrinks to fit. */
export const CONSENT_ANSWER_LINES_LARGE = 2;
export const CONSENT_ANSWER_MIN_SCALE = 0.7;

/** Reminder row checkbox and alert badges, in points at the default text size. */
export const CHECK = 26;
export const CHECK_ICON = 18;
export const CHIP = 30;
export const CHIP_ICON = 17;
/** The checkbox and badges grow with the text, but less than it: they cost the title width. */
export const CHECK_SCALE_CAP = 1.5;
export const CHIP_SCALE_CAP = 1.5;
/** Width of each swipe action (Done, Snooze, Delete). */
export const ACTION_WIDTH = 84;

/** The floating add button's diameter: fixed, so it covers as little of the list as possible. */
export const ADD_BUTTON_SIZE = 60;

/** Pinned notes shown on Home: a short card, so "Next up" stays above the fold on an iPhone SE. */
export const PINNED_NOTES_LIMIT = 3;
/** At large text sizes, or while another card shows above, one pinned note only. */
export const PINNED_NOTES_LIMIT_LARGE = 1;
/** The category colour dot and the pin icon beside each pinned note's title. */
export const PINNED_DOT = 10;
export const PINNED_ICON = 15;

/** The icon in a Next up button (and the check drawn in Done's place). */
export const HERO_ICON_SIZE = 16;

/** All clear celebrates only when a Done tapped on Home within this long cleared today's last open reminder. */
export const ALL_CLEAR_WINDOW_MS = 2000;
/** The All clear badge (with the check that draws itself) over Home, in points. */
export const ALL_CLEAR_BADGE = 88;
export const ALL_CLEAR_CHECK = 52;
/** The badge sits this share of the screen's height down from the top. */
export const ALL_CLEAR_TOP = 0.32;
/** The badge pops in from this size; the check starts drawing this long after. */
export const ALL_CLEAR_BADGE_FROM = 0.6;
export const ALL_CLEAR_CHECK_DELAY_MS = 120;
/** The whole celebration lasts this long, then the badge fades out over ALL_CLEAR_FADE_MS. */
export const ALL_CLEAR_MS = 1200;
export const ALL_CLEAR_FADE_MS = 200;

/** How long Home's "Saved" banner stays after Siri adds a reminder (ms). */
export const SAVED_BANNER_MS = 3000;

/** The banner's clock ticks per minute ("Tomorrow" vs "Today" only changes at midnight). */
export const MINUTE_MS = 60_000;

/** FlashList's keep-the-visible-row-in-place is off on Home (see HomeScreen). */
export const HOME_SCROLL_POSITION = { disabled: true } as const;
