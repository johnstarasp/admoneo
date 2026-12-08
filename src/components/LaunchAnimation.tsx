import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { type AnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { styles } from './LaunchAnimation.styles';
import { LAUNCH_TILE_SIZE } from './launch/geometry';
import { LogoTile } from './launch/LogoTile';

type LaunchAnimationProps = {
  splashBg: string;
  width: number;
  height: number;
  /** Touches go through to the app (the logo is leaving, or Reduce Motion is on). */
  passThrough: boolean;
  skip: () => void;
  ring: SharedValue<number>;
  badge: SharedValue<number>;
  overlayStyle: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
  bgStyle: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
  tileStyle: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
};

/** Brand launch overlay: the splash background and the logo tile, drawn from the timeline's values. */
export const LaunchAnimation = ({
  splashBg,
  width,
  height,
  passThrough,
  skip,
  ring,
  badge,
  overlayStyle,
  bgStyle,
  tileStyle,
}: LaunchAnimationProps) => (
  <Animated.View
    testID="launch-animation"
    pointerEvents={passThrough ? 'none' : 'auto'}
    onTouchEnd={skip}
    accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants"
    style={[StyleSheet.absoluteFill, styles.overlay, overlayStyle]}>
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: splashBg }, bgStyle]} />
    <Animated.View
      style={[styles.tile, { left: (width - LAUNCH_TILE_SIZE) / 2, top: (height - LAUNCH_TILE_SIZE) / 2 }, tileStyle]}>
      <LogoTile size={LAUNCH_TILE_SIZE} ring={ring} badge={badge} idPrefix="launch" />
    </Animated.View>
  </Animated.View>
);
