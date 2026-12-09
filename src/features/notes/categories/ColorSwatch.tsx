import { memo } from 'react';

import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import type { CategoryColor } from '@/domain/notes';
import { useTheme } from '@/theme';
import { categoryColor } from '@/theme/category-colors';

import { styles } from './ColorSwatch.styles';
import { SWATCH_CHECK_SIZE } from './constants';

type ColorSwatchProps = {
  value: CategoryColor;
  label: string;
  selected: boolean;
  onSelect: (value: CategoryColor) => void;
};

/** One colour choice in the editor: a round swatch, with a check when chosen. */
export const ColorSwatch = memo(({ value, label, selected, onSelect }: ColorSwatchProps) => {
  const { scheme } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      onPress={() => onSelect(value)}
      hitSlop={0}
      style={[styles.swatch, { backgroundColor: categoryColor(value, scheme) }]}>
      {selected ? <Icon name="check" size={SWATCH_CHECK_SIZE} color="background" /> : null}
    </Pressable>
  );
});
ColorSwatch.displayName = 'ColorSwatch';
