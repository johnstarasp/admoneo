import { memo } from 'react';
import { type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';

import { LAUNCH_NAME } from './constants';
import { NAME_LINE_HEIGHT, styles } from './LaunchName.styles';

type LaunchNameProps = {
  /** The name's centre line. */
  centerY: number;
  color: string;
  nameStyle: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
  letterStyles: StyleProp<AnimatedStyle<StyleProp<TextStyle>>>[];
};

/** The app's name rising out of the press, one letter after another. Fixed size: never scaled by the system text size. */
export const LaunchName = memo(({ centerY, color, nameStyle, letterStyles }: LaunchNameProps) => (
  <Animated.View
    testID="launch-name"
    pointerEvents="none"
    style={[styles.row, { top: centerY - NAME_LINE_HEIGHT / 2, height: NAME_LINE_HEIGHT }, nameStyle]}>
    {[...LAUNCH_NAME].map((ch, i) => (
      <Animated.Text
        // The letters of a fixed word: their order never changes.
        key={i}
        allowFontScaling={false}
        style={[styles.letter, { color }, letterStyles[i]]}>
        {ch}
      </Animated.Text>
    ))}
  </Animated.View>
));
LaunchName.displayName = 'LaunchName';

