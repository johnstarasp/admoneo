import { memo } from 'react';

import type { IconName, IconSpec } from '@/components/icons';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';

import { CHIP_ICON_SIZE } from '../constants';
import { styles } from './FilterChip.styles';

type FilterChipProps = {
  label: string;
  selected: boolean;
  icon?: IconName | IconSpec;
  /** The icon's colour (a category accent); theme text colour otherwise. */
  tint?: string;
  onPress: () => void;
};

/** One pill in the Notes filter row; filled with the brand tint when selected. */
export const FilterChip = memo(({ label, selected, icon, tint, onPress }: FilterChipProps) => {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      hitSlop={4}
      style={[styles.chip, { backgroundColor: selected ? colors.tint : colors.cardPressed }]}>
      {icon ? (
        <Icon name={icon} size={CHIP_ICON_SIZE} color={selected ? 'onTint' : 'text'} tint={selected ? undefined : tint} />
      ) : null}
      <Text variant="callout" color={selected ? 'onTint' : 'text'} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
});
FilterChip.displayName = 'FilterChip';
