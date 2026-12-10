import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/Icon';
import { useTheme } from '@/theme';

import { EMPTY_ILLUSTRATION_ICON } from './constants';
import { styles } from './Delight.styles';

type EmptyIllustrationProps = {
  icon: IconName;
  /** Its slow idle float, from useIdleFloat. */
  floatStyle?: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
};

/** An empty state's small round illustration: an icon on the hero tint. Decorative. */
export const EmptyIllustration = ({ icon, floatStyle }: EmptyIllustrationProps) => {
  const { colors } = useTheme();
  return (
    <Animated.View
      testID="empty-illustration"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.illustration, { backgroundColor: colors.heroAction }, floatStyle]}>
      <Icon name={icon} size={EMPTY_ILLUSTRATION_ICON} color="onHero" />
    </Animated.View>
  );
};
