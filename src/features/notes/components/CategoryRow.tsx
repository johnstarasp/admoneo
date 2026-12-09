import { View } from 'react-native';

import type { IconSpec } from '@/components/icons';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { CategoryColor } from '@/domain/notes';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { categoryColor } from '@/theme/category-colors';

import { EDITOR_CATEGORY_ICON_SIZE } from '../constants';
import { styles } from './CategoryRow.styles';

type CategoryRowProps = {
  label: string;
  /** The category's colour and icon, or null for "No category". */
  color: CategoryColor | null;
  icon: IconSpec | null;
  onPress: () => void;
};

/** The editor's category line under the title: colour dot, icon and name (or "No category"); opens the list. */
export const CategoryRow = ({ label, color, icon, onPress }: CategoryRowProps) => {
  const t = useT();
  const { scheme } = useTheme();
  const tint = color ? categoryColor(color, scheme) : undefined;
  return (
    <Pressable
      testID="note-category-row"
      onPress={onPress}
      accessibilityLabel={`${t('notes.category')}: ${label}`}
      accessibilityHint={t('notes.chooseCategory')}
      style={styles.row}>
      {tint ? <View testID="note-category-dot" style={[styles.dot, { backgroundColor: tint }]} /> : null}
      <Icon name={icon ?? 'tag'} size={EDITOR_CATEGORY_ICON_SIZE} tint={tint} color="textMuted" />
      <Text variant="callout" color={tint ? 'text' : 'textMuted'} style={styles.label}>
        {label}
      </Text>
      <Icon name="chevron-right" size={EDITOR_CATEGORY_ICON_SIZE} color="textMuted" />
    </Pressable>
  );
};
