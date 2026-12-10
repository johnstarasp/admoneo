import type { Edge } from 'react-native-safe-area-context';

import type { ColorRole } from '@/theme';

import type { PromptDialogTone } from './prompt-dialog-button';

/** Smallest touch target for any pressable, in points (Apple HIG / Material: 44–48). */
export const MIN_TARGET = 44;

/** A bottom sheet is as tall as its content, but never taller than this share of the screen; its rows scroll then. */
export const SHEET_MAX_HEIGHT = '75%';
/**
 * An action sheet (a few actions under a long title) may grow taller, so at the largest text on a small phone its last
 * action (Delete) still shows instead of scrolling out of sight.
 */
export const ACTION_SHEET_MAX_HEIGHT = '90%';

/** A bottom sheet pads only the bottom edge (home indicator / gesture bar). */
export const SHEET_EDGES: Edge[] = ['bottom'];

/** Dragged down past this share of its height, a bottom sheet closes on release; less, and it snaps back. */
export const SHEET_CLOSE_FRACTION = 0.3;
/** A downward fling faster than this (points per second) closes a bottom sheet however short the drag. */
export const SHEET_FLING_VELOCITY = 1000;
/** A drag on a bottom sheet starts after this many points down, so taps and short wobbles stay taps. */
export const SHEET_DRAG_START = 10;
/** A bottom sheet's list reports its scroll position at most this often, in ms (once a frame). */
export const SHEET_SCROLL_EVENT_THROTTLE = 16;
/** The grab handle at the top of a bottom sheet, in points. */
export const SHEET_HANDLE_WIDTH = 36;
export const SHEET_HANDLE_HEIGHT = 5;

/* eslint-disable no-restricted-syntax -- Google's "G" mark keeps Google's own colours (Google sign-in branding). */
export const G_BLUE = '#4285F4';

export const G_GREEN = '#34A853';

export const G_YELLOW = '#FBBC05';

export const G_RED = '#EA4335';

/* eslint-enable no-restricted-syntax */

export const MARK_SIZE = 18;

/** Sign-in buttons are 44 pt tall at the default text size. */
export const SIGN_IN_BUTTON_HEIGHT = 44;

/** They grow with the text up to this factor; the label then shrinks to fit. */
export const SIGN_IN_BUTTON_SCALE_CAP = 1.6;

/** An action sheet row's icon (and its check), in points at the default text size. */
export const SHEET_ACTION_ICON_SIZE = 22;

/** A prompt dialog's card is at most this wide, in points; narrower screens leave a margin on each side. */
export const DIALOG_MAX_WIDTH = 340;
/** A prompt dialog's card grows from this scale as it fades in. */
export const DIALOG_START_SCALE = 0.95;
/** A prompt dialog button's label colour: the action in the tint, Delete in red, Cancel muted. */
export const PROMPT_TONE_COLOR: Record<PromptDialogTone, ColorRole> = {
  default: 'tint',
  cancel: 'textMuted',
  destructive: 'alarm',
};
