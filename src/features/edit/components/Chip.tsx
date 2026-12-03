import { memo } from 'react';
import { StyleSheet } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { radii, space, useTheme } from '@/theme';

/** Pill option: tint fill with onTint text when selected, card fill otherwise. */
export const Chip = memo(function Chip({
  label,
  selected,
  icon,
  accessibilityLabel,
  onPress,
}: {
  label: string;
  selected: boolean;
  icon?: IconName;
  accessibilityLabel?: string;
  onPress: () => void;
}) {
  const { colors, shadows } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      hitSlop={4}
      style={[styles.chip, { backgroundColor: selected ? colors.tint : colors.card }, selected ? null : shadows.card]}>
      {icon ? <Icon name={icon} size={15} color={selected ? 'onTint' : 'text'} /> : null}
      <Text variant="callout" color={selected ? 'onTint' : 'text'}>
        {label}
      </Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    paddingHorizontal: space.md + 2,
    paddingVertical: space.sm,
    borderRadius: radii.pill,
  },
});
