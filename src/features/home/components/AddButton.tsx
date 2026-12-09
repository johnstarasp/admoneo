import { GlassView } from 'expo-glass-effect';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';

import { styles } from './AddButton.styles';
import { ADD_BUTTON_SIZE } from './constants';

type AddButtonProps = {
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  glass: boolean;
  /** Defaults to "Add reminder". */
  accessibilityLabel?: string;
};

/** Floating "+" — Liquid Glass tinted with the brand colour on iOS 26+, a solid tint circle elsewhere. */
export const AddButton = ({ onPress, style, glass, accessibilityLabel }: AddButtonProps) => {
  const t = useT();
  const { colors, shadows } = useTheme();
  // Fixed: the floating button keeps its size so it covers as little of the list as possible.
  const glyph = <Icon name="plus" size={28} color="onTint" fixedSize />;
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={accessibilityLabel ?? t('a11y.addReminder')}
      style={[styles.button, style]}
      android_ripple={{ color: colors.cardPressed, borderless: true, radius: ADD_BUTTON_SIZE / 2 }}>
      {glass ? (
        <GlassView glassEffectStyle="regular" tintColor={colors.tint} isInteractive style={styles.circle}>
          {glyph}
        </GlassView>
      ) : (
        <View style={[styles.circle, { backgroundColor: colors.tint }, shadows.floating]}>{glyph}</View>
      )}
    </Pressable>
  );
};
