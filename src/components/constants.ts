import type { Edge } from 'react-native-safe-area-context';

/** Smallest touch target for any pressable, in points (Apple HIG / Material: 44–48). */
export const MIN_TARGET = 44;

/** A bottom sheet is as tall as its content, but never taller than this share of the screen; its rows scroll then. */
export const SHEET_MAX_HEIGHT = '75%';

/** A bottom sheet pads only the bottom edge (home indicator / gesture bar). */
export const SHEET_EDGES: Edge[] = ['bottom'];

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
