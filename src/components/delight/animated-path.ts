import Animated from 'react-native-reanimated';
import { Path } from 'react-native-svg';

/** An SVG path whose props (the stroke's dash offset) animate on the UI thread. */
export const AnimatedPath = Animated.createAnimatedComponent(Path);
