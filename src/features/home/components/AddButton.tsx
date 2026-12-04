import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { memo, useState } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';

const SIZE = 60;

function canUseGlass(): boolean {
  return Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
}

/** Floating "+" — Liquid Glass tinted with the brand colour on iOS 26+, a solid tint circle elsewhere. */
export const AddButton = memo(function AddButton({
  onPress,
  style,
}: {
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useT();
  const { colors, shadows } = useTheme();
  const [glass] = useState(canUseGlass);

  // Fixed: the floating button keeps its size so it covers as little of the list as possible.
  const glyph = <Icon name="plus" size={28} color="onTint" fixedSize />;
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={t('a11y.addReminder')}
      style={[styles.button, style]}
      android_ripple={{ color: colors.cardPressed, borderless: true, radius: SIZE / 2 }}>
      {glass ? (
        <GlassView glassEffectStyle="regular" tintColor={colors.tint} isInteractive style={styles.circle}>
          {glyph}
        </GlassView>
      ) : (
        <View style={[styles.circle, { backgroundColor: colors.tint }, shadows.floating]}>{glyph}</View>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  button: { width: SIZE, height: SIZE },
  circle: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
