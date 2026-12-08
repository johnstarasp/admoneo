import type { Ref } from 'react';
import {
  Platform,
  Pressable as RNPressable,
  type PressableInstance,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '@/theme';

import { MIN_TARGET } from './constants';

export type AppPressableProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  ref?: Ref<PressableInstance>;
};

/** Pressable with a >=44pt touch target, ripple on Android and opacity feedback on iOS. */
export const Pressable = ({ style, hitSlop, android_ripple, ...rest }: AppPressableProps) => {
  const { colors } = useTheme();
  return (
    <RNPressable
      accessibilityRole="button"
      hitSlop={hitSlop ?? 8}
      android_ripple={android_ripple ?? { color: colors.cardPressed }}
      {...rest}
      style={({ pressed }) => [
        { minHeight: MIN_TARGET, minWidth: MIN_TARGET },
        Platform.OS === 'ios' && pressed ? { opacity: 0.6 } : null,
        style,
      ]}
    />
  );
};
