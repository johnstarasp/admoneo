import { View } from 'react-native';

import type { IconSpec } from '@/components/icons';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { CategoryColor } from '@/domain/notes';
import { useTheme } from '@/theme';
import { categoryColor } from '@/theme/category-colors';

import { EDITOR_CATEGORY_ICON_SIZE } from '../constants';
import { styles } from './CategoryOption.styles';

/** One choice in the category list: a category, or "No category" (id null). */
export type CategoryChoice = {
  id: string | null;
  label: string;
  color: CategoryColor | null;
  icon: IconSpec | null;
  selected: boolean;
};

type CategoryOptionProps = { choice: CategoryChoice; onPress: () => void };

/** A radio row in the category list: colour dot, icon, name and a check when chosen. */
export const CategoryOption = ({ choice, onPress }: CategoryOptionProps) => {
  const { colors, scheme } = useTheme();
  const tint = choice.color ? categoryColor(choice.color, scheme) : undefined;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={choice.label}
      accessibilityState={{ checked: choice.selected }}
      style={styles.row}>
      <View style={[styles.dot, { backgroundColor: tint ?? colors.separator }]} />
      <Icon name={choice.icon ?? 'tag'} size={EDITOR_CATEGORY_ICON_SIZE} tint={tint} color="textMuted" />
      <Text variant="body" style={styles.label}>
        {choice.label}
      </Text>
      {choice.selected ? <Icon name="check" size={EDITOR_CATEGORY_ICON_SIZE} color="tint" /> : null}
    </Pressable>
  );
};
