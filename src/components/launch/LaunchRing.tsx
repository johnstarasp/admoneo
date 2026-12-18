import { memo } from 'react';
import { StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import type { AnimatedCircleProps } from './animated-props';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type LaunchRingProps = {
  cx: number;
  cy: number;
  color: string;
  ringProps: AnimatedCircleProps;
  glowProps: AnimatedCircleProps;
};

/** One soft ring and a faint glow spreading from the press. */
export const LaunchRing = memo(({ cx, cy, color, ringProps, glowProps }: LaunchRingProps) => (
  <Svg testID="launch-ring" pointerEvents="none" style={StyleSheet.absoluteFill}>
    <Defs>
      <RadialGradient id="launchGlow" cx="50%" cy="50%" r="50%">
        <Stop offset="0" stopColor={color} stopOpacity={0.35} />
        <Stop offset="1" stopColor={color} stopOpacity={0} />
      </RadialGradient>
    </Defs>
    <AnimatedCircle cx={cx} cy={cy} r={0} fill="url(#launchGlow)" animatedProps={glowProps} />
    <AnimatedCircle cx={cx} cy={cy} r={0} fill="none" stroke={color} animatedProps={ringProps} />
  </Svg>
));
LaunchRing.displayName = 'LaunchRing';
