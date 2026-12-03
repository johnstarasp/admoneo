import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme';

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors, radii, shadows, space } = useTheme();
  return (
    <View
      style={[
        { backgroundColor: colors.card, borderRadius: radii.md, padding: space.lg },
        shadows.card,
        style,
      ]}>
      {children}
    </View>
  );
}
