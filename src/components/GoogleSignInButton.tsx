import { memo } from 'react';

import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import { ICON_SCALE_CAP, scaledSize, useTextScale } from '@/theme/useTextScale';

import { MARK_SIZE } from './constants';
import { GoogleMark } from './GoogleMark';
import { styles } from './GoogleSignInButton.styles';

/** "Sign in with Google": the G mark on a card-coloured, outlined button (theme tokens for everything else). */
export const GoogleSignInButton = memo(({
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
}) => {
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
GoogleSignInButton.displayName = 'GoogleSignInButton';

