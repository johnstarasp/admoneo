import { Pressable } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import { BAR_ICON_SIZE, DISABLED_OPACITY } from './constants';
import type { SelectionBarAction } from './selection-bar-action';
import { styles } from './SelectionBar.styles';
import { BAR_ENTER, BAR_EXIT } from './transitions';

type SelectionBarProps = {
  actions: SelectionBarAction[];
  /** Distance from the screen's bottom edge. */
  bottom: number;
};

/** The floating bar of bulk actions shown while selecting. Large text shows icons only. */
export const SelectionBar = ({ actions, bottom }: SelectionBarProps) => {
  const { colors } = useTheme();
  const { isLarge } = useTextScale();
  return (
    <Animated.View entering={BAR_ENTER} exiting={BAR_EXIT} style={[styles.bar, { bottom, backgroundColor: colors.card }]}>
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
            <Icon name={a.icon} size={BAR_ICON_SIZE} color={color} />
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
