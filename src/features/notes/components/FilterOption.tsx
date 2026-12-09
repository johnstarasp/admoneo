import type { IconName, IconSpec } from '@/components/icons';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { CategoryColor } from '@/domain/notes';
import { useTheme } from '@/theme';
import { categoryColor } from '@/theme/category-colors';

import { FILTER_OPTION_ICON_SIZE } from '../constants';
import { styles } from './FilterOption.styles';

type FilterOptionProps = {
  label: string;
  icon?: IconName | IconSpec;
  color?: CategoryColor;
  /** A tick box that is ticked or not; leave out for a plain button row (Edit categories). */
  checked?: boolean;
  onPress: () => void;
};

/** One row of the filter sheet. The name wraps, so large text never cuts it off. */
export const FilterOption = ({ label, icon, color, checked, onPress }: FilterOptionProps) => {
  const { scheme } = useTheme();
  const isCheckbox = checked !== undefined;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={isCheckbox ? 'checkbox' : 'button'}
      accessibilityLabel={label}
      accessibilityState={isCheckbox ? { checked } : undefined}
      style={styles.row}>
      {icon ? (
        <Icon name={icon} size={FILTER_OPTION_ICON_SIZE} color="textMuted" tint={color ? categoryColor(color, scheme) : undefined} />
      ) : null}
      <Text variant="body" style={styles.label}>
        {label}
      </Text>
      {checked ? <Icon name="check" size={FILTER_OPTION_ICON_SIZE} color="tint" /> : null}
    </Pressable>
  );
};
