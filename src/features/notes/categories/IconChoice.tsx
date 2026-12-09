import { memo } from 'react';

import type { IconSpec } from '@/components/icons';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { useTheme } from '@/theme';
import { categoryColor } from '@/theme/category-colors';
import type { CategoryColor } from '@/domain/notes';

import { ICON_GLYPH_SIZE } from './constants';
import { styles } from './IconChoice.styles';

type IconChoiceProps = {
  value: string;
  label: string;
  spec: IconSpec;
  /** The colour chosen above, so the grid previews the result. */
  color: CategoryColor;
  selected: boolean;
  onSelect: (value: string) => void;
};

/** One icon choice in the editor's grid; the chosen one is outlined. */
export const IconChoice = memo(({ value, label, spec, color, selected, onSelect }: IconChoiceProps) => {
  const { colors, scheme } = useTheme();
  const tint = categoryColor(color, scheme);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      onPress={() => onSelect(value)}
      hitSlop={0}
      style={[
        styles.cell,
        { borderColor: selected ? tint : 'transparent', backgroundColor: selected ? colors.card : 'transparent' },
      ]}>
      <Icon name={spec} size={ICON_GLYPH_SIZE} tint={selected ? tint : undefined} color="textMuted" />
    </Pressable>
  );
});
IconChoice.displayName = 'IconChoice';
