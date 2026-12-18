import { memo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import { brand } from '@/theme';

import { PAW_BASE, PAW_BOX, PAW_TOES } from './constants';
import { styles } from './LaunchPaw.styles';

type LaunchPawProps = {
  /** The paw's centre on screen, before its animated offset. */
  left: number;
  top: number;
  color: string;
  pawStyle: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
  shadowStyle: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
};


/** The big paw seen from below (an ink mitten with lilac beans) and its soft shadow, both moved by the timeline. */
export const LaunchPaw = memo(({ left, top, color, pawStyle, shadowStyle }: LaunchPawProps) => {
  const BOX = PAW_BOX;
  const C = BOX / 2;
  const R = PAW_BASE;
  const box = { left: left - C, top: top - C, width: BOX, height: BOX };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.layer, box, shadowStyle]}>
        <Svg width={BOX} height={BOX}>
          <Defs>
            <RadialGradient id="launchPawShadow" cx="50%" cy="50%" r="50%">
              <Stop offset="0.55" stopColor={color} stopOpacity={1} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse cx={C} cy={C} rx={R * 1.15} ry={R * 1.15} fill="url(#launchPawShadow)" />
        </Svg>
      </Animated.View>
      <Animated.View testID="launch-paw" style={[styles.layer, box, pawStyle]}>
        <Svg width={BOX} height={BOX}>
          <Ellipse cx={C} cy={C} rx={R} ry={R * 0.9} fill={color} />
          <Ellipse cx={C} cy={C + R * 0.22} rx={R * 0.42} ry={R * 0.32} fill={brand.bean} />
          {PAW_TOES.map((toe) => (
            <Ellipse
              key={toe.f}
              cx={C + toe.f * R}
              cy={C - R * (toe.outer ? 0.28 : 0.46)}
              rx={R * 0.15}
              ry={R * 0.19}
              fill={brand.bean}
            />
          ))}
        </Svg>
      </Animated.View>
    </View>
  );
});
LaunchPaw.displayName = 'LaunchPaw';
