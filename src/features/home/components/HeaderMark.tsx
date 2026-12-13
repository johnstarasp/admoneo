import type { ComponentRef, Ref } from 'react';
import type { StyleProp, View, ViewStyle } from 'react-native';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';

import { LogoTile } from '@/components/launch/LogoTile';

type HeaderMarkProps = {
  size: number;
  /** The dark tile, in the app's dark theme. */
  dark: boolean;
  ref: Ref<ComponentRef<typeof View>>;
  onLayout: () => void;
  fadeStyle: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
};

/** The app's brand mark beside the title. Decorative: the title already says "Reminders". */
export const HeaderMark = ({ size, dark, ref, onLayout, fadeStyle }: HeaderMarkProps) => (
  <Animated.View
    ref={ref}
    testID="header-brand-mark"
    onLayout={onLayout}
    style={[{ width: size, height: size }, fadeStyle]}
    accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants">
    <LogoTile size={size} dark={dark} idPrefix="headerMark" />
  </Animated.View>
);
