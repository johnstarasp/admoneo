import { Pressable } from 'react-native';
import Animated, { ReduceMotion, SlideInDown, SlideOutDown } from 'react-native-reanimated';

import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { motion, useTheme } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import { DISABLED_OPACITY } from './constants';
import type { SelectionBarAction } from './selection-bar-action';
import { styles } from './SelectionBar.styles';

type SelectionBarProps = {
  actions: SelectionBarAction[];
  /** Distance from the screen's bottom edge. */
  bottom: number;
};

const ENTER = SlideInDown.duration(motion.normal).reduceMotion(ReduceMotion.System);
const EXIT = SlideOutDown.duration(motion.fast).reduceMotion(ReduceMotion.System);

/** The floating bar of bulk actions shown while selecting. Large text shows icons only. */
export const SelectionBar = ({ actions, bottom }: SelectionBarProps) => {
  const { colors } = useTheme();
  const { isLarge } = useTextScale();
  return (
    <Animated.View entering={ENTER} exiting={EXIT} style={[styles.bar, { bottom, backgroundColor: colors.card }]}>
      {actions.map((a) => {
        const color = a.destructive ? 'overdue' : 'tint';
        return (
          <Pressable
            key={a.key}
            testID={`selection-bar-${a.key}`}
            accessibilityRole="button"
            accessibilityLabel={a.label}
            accessibilityState={{ disabled: !!a.disabled }}
            disabled={a.disabled}
            onPress={a.onPress}
            style={[styles.action, a.disabled ? { opacity: DISABLED_OPACITY } : null]}>
            <Icon name={a.icon} size={22} color={color} />
            {isLarge ? null : (
              <Text variant="caption" color={color} numberOfLines={1}>
                {a.label}
              </Text>
            )}
          </Pressable>
        );
      })}
    </Animated.View>
  );
};
