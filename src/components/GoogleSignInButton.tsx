import { memo } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { radii, space, useTheme } from '@/theme';
import { ICON_SCALE_CAP, scaledSize, useTextScale } from '@/theme/useTextScale';

/* eslint-disable no-restricted-syntax -- Google's "G" mark keeps Google's own colours (Google sign-in branding). */
const G_BLUE = '#4285F4';
const G_GREEN = '#34A853';
const G_YELLOW = '#FBBC05';
const G_RED = '#EA4335';
/* eslint-enable no-restricted-syntax */

const MARK_SIZE = 18;
/** Sign-in buttons are 44 pt tall at the default text size. */
const SIGN_IN_BUTTON_HEIGHT = 44;
/** They grow with the text up to this factor; the label then shrinks to fit. */
const SIGN_IN_BUTTON_SCALE_CAP = 1.6;

/**
 * One height for the Apple and Google sign-in buttons, 44 × min(fontScale, 1.6). Apple's native button scales
 * its title with its height, not with Dynamic Type, so both follow this shared value and stay the same size.
 */
export function signInButtonHeight(fontScale: number): number {
  return scaledSize(SIGN_IN_BUTTON_HEIGHT, fontScale, SIGN_IN_BUTTON_SCALE_CAP);
}

/** The four-colour Google "G" (official 48×48 artwork). Decorative: the button carries the label. */
function GoogleMark({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" accessible={false} importantForAccessibility="no">
      <Path
        fill={G_RED}
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <Path
        fill={G_BLUE}
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <Path
        fill={G_YELLOW}
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <Path
        fill={G_GREEN}
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </Svg>
  );
}

/** "Sign in with Google": the G mark on a card-coloured, outlined button (theme tokens for everything else). */
export const GoogleSignInButton = memo(function GoogleSignInButton({
  label,
  disabled,
  height,
  onPress,
}: {
  label: string;
  disabled: boolean;
  /** Shared with the Apple button beside it (signInButtonHeight); both grow with the text size. */
  height: number;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const { fontScale } = useTextScale();
  const markSize = scaledSize(MARK_SIZE, fontScale, ICON_SCALE_CAP);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={[
        styles.button,
        { height },
        { backgroundColor: colors.card, borderColor: colors.textMuted, opacity: disabled ? 0.45 : 1 },
      ]}>
      <GoogleMark size={markSize} />
      {/* One line that shrinks to fit: the height is shared with the Apple button. */}
      <Text variant="headline" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={styles.label}>
        {label}
      </Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    borderWidth: 1,
    borderRadius: radii.md,
  },
  label: { flexShrink: 1 },
});
