import { memo } from 'react';
import { StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import type { AnimatedPathProps } from './animated-props';

import { FEATHER_STEPS } from './constants';

const AnimatedPath = Animated.createAnimatedComponent(Path);

type LaunchRevealProps = {
  color: string;
  /** The splash with Home's hole cut in it. */
  outsideProps: AnimatedPathProps;
  /** The feathered edge, innermost (faintest) ring first. */
  featherProps: AnimatedPathProps[];
};

/** The splash background, with Home opening through it from the poke point. */
export const LaunchReveal = memo(({ color, outsideProps, featherProps }: LaunchRevealProps) => (
  <Svg testID="launch-reveal" pointerEvents="none" style={StyleSheet.absoluteFill}>
    <AnimatedPath d="M0 0" fill={color} fillRule="evenodd" animatedProps={outsideProps} />
    {featherProps.map((props, i) => (
      <AnimatedPath
        // A fixed list of rings: its order never changes.
        key={i}
        d="M0 0"
        fill={color}
        fillRule="evenodd"
        opacity={(i + 0.5) / FEATHER_STEPS}
        animatedProps={props}
      />
    ))}
  </Svg>
));
LaunchReveal.displayName = 'LaunchReveal';
