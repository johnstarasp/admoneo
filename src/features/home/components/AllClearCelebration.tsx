import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { type AnimatedStyle, type SharedValue } from 'react-native-reanimated';

import type { ConfettiPiece } from '@/components/delight/confetti';
import { AnimatedCheck } from '@/components/delight/AnimatedCheck';
import { ConfettiBurst } from '@/components/delight/ConfettiBurst';
import type { useCheckDraw } from '@/components/delight/use-check-draw';
import { useTheme } from '@/theme';

import { styles } from './AllClearCelebration.styles';
import { ALL_CLEAR_CHECK } from './constants';

type AllClearCelebrationProps = {
  visible: boolean;
  badgeStyle: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
  checkProps: ReturnType<typeof useCheckDraw>['checkProps'];
  /** No confetti with Reduce Motion. */
  showConfetti: boolean;
  pieces: ConfettiPiece[];
  progress: SharedValue<number>;
};

/** "All clear" over Home: a round badge whose check draws itself, and a confetti burst. Never takes a touch. */
export const AllClearCelebration = ({
  visible,
  badgeStyle,
  checkProps,
  showConfetti,
  pieces,
  progress,
}: AllClearCelebrationProps) => {
  const { colors } = useTheme();
  if (!visible) return null;
  return (
    <View
      testID="all-clear-celebration"
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <View style={styles.anchor}>
        {showConfetti ? (
          <View style={styles.burst}>
            <ConfettiBurst pieces={pieces} progress={progress} />
          </View>
        ) : null}
        <Animated.View style={[styles.badge, { backgroundColor: colors.done }, badgeStyle]}>
          <AnimatedCheck size={ALL_CLEAR_CHECK} color={colors.onTint} checkProps={checkProps} />
        </Animated.View>
      </View>
    </View>
  );
};
