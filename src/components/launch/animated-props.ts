import type { useAnimatedProps } from 'react-native-reanimated';
import type { CircleProps, PathProps } from 'react-native-svg';

/** What useAnimatedProps hands to an animated SVG circle / path. */
export type AnimatedCircleProps = ReturnType<typeof useAnimatedProps<CircleProps>>;
export type AnimatedPathProps = ReturnType<typeof useAnimatedProps<PathProps>>;
