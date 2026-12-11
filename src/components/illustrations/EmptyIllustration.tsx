import { memo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';

import { illustrationColors, useTheme } from '@/theme';

import { styles } from './EmptyIllustration.styles';
import { useIllustrationSize } from './illustration-size';
import { ILLUSTRATIONS } from './registry';
import type { IllustrationKind } from './types';

type EmptyIllustrationProps = {
  kind: IllustrationKind;
  /** Its slow idle float, from useIdleFloat. */
  floatStyle?: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
  /** A fixed size in points, for a screen with less room; default: sized for the text scale and window. */
  size?: number;
};

/**
 * An empty state's illustration, in the scheme's colours and sized for the text scale. Decorative: hidden from
 * assistive tech (the title says it all).
 */
export const EmptyIllustration = memo(({ kind, floatStyle, size: fixedSize }: EmptyIllustrationProps) => {
  const { scheme } = useTheme();
  const fitted = useIllustrationSize();
  const size = fixedSize ?? fitted;
  const Illustration = ILLUSTRATIONS[kind];
  return (
    <Animated.View
      testID="empty-illustration"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.frame, { width: size, height: size }, floatStyle]}>
      <Illustration colors={illustrationColors(scheme)} size={size} />
    </Animated.View>
  );
});
EmptyIllustration.displayName = 'EmptyIllustration';
