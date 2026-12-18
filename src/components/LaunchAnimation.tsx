import { StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { type AnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { brand } from '@/theme';

import { styles } from './LaunchAnimation.styles';
import type { AnimatedCircleProps, AnimatedPathProps } from './launch/animated-props';
import { LAUNCH_TILE_SIZE } from './launch/geometry';
import { LaunchName } from './launch/LaunchName';
import { LaunchPaw } from './launch/LaunchPaw';
import { LaunchReveal } from './launch/LaunchReveal';
import { LaunchRing } from './launch/LaunchRing';
import { LogoTile } from './launch/LogoTile';

type AnimatedViewStyle = StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;

type LaunchAnimationProps = {
  splashBg: string;
  /** The system scheme, as the native splash uses. */
  dark: boolean;
  width: number;
  height: number;
  /** Where the paw presses (and Home opens from). */
  pointX: number;
  pointY: number;
  /** Touches go through to the app (the logo is leaving, or Reduce Motion is on). */
  passThrough: boolean;
  skip: () => void;
  rise: SharedValue<number>;
  blink: SharedValue<number>;
  check: SharedValue<number>;
  pawLifted: SharedValue<number>;
  pawTuck: SharedValue<number>;
  overlayStyle: AnimatedViewStyle;
  tileStyle: AnimatedViewStyle;
  pawStyle: AnimatedViewStyle;
  shadowStyle: AnimatedViewStyle;
  ringProps: AnimatedCircleProps;
  glowProps: AnimatedCircleProps;
  nameStyle: AnimatedViewStyle;
  letterStyles: StyleProp<AnimatedStyle<StyleProp<TextStyle>>>[];
  outsideProps: AnimatedPathProps;
  featherProps: AnimatedPathProps[];
};

/** Brand launch overlay: the splash (Home opening through it), the ring, the name, the logo tile and the big paw. */
export const LaunchAnimation = ({
  splashBg,
  dark,
  width,
  height,
  pointX,
  pointY,
  passThrough,
  skip,
  rise,
  blink,
  check,
  pawLifted,
  pawTuck,
  overlayStyle,
  tileStyle,
  pawStyle,
  shadowStyle,
  ringProps,
  glowProps,
  nameStyle,
  letterStyles,
  outsideProps,
  featherProps,
}: LaunchAnimationProps) => (
  <Animated.View
    testID="launch-animation"
    pointerEvents={passThrough ? 'none' : 'auto'}
    onTouchEnd={skip}
    accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants"
    style={[StyleSheet.absoluteFill, styles.overlay, overlayStyle]}>
    <LaunchReveal color={splashBg} outsideProps={outsideProps} featherProps={featherProps} />
    <LaunchRing cx={pointX} cy={pointY} color={brand.peri} ringProps={ringProps} glowProps={glowProps} />
    <LaunchName
      centerY={pointY}
      color={dark ? brand.cream : brand.ink}
      nameStyle={nameStyle}
      letterStyles={letterStyles}
    />
    <Animated.View
      style={[styles.tile, { left: (width - LAUNCH_TILE_SIZE) / 2, top: (height - LAUNCH_TILE_SIZE) / 2 }, tileStyle]}>
      <LogoTile
        size={LAUNCH_TILE_SIZE}
        dark={dark}
        rise={rise}
        blink={blink}
        check={check}
        pawLifted={pawLifted}
        pawTuck={pawTuck}
        idPrefix="launch"
      />
    </Animated.View>
    <LaunchPaw
      left={width / 2}
      top={height / 2}
      color={dark ? brand.darkTile : brand.ink}
      pawStyle={pawStyle}
      shadowStyle={shadowStyle}
    />
  </Animated.View>
);
