import type { IconName, IconSpec } from '@/components/icons';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { CategoryColor } from '@/domain/notes';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { categoryColor } from '@/theme/category-colors';
import { useTextScale } from '@/theme/useTextScale';

import { FILTER_ICON_SIZE, FILTER_LABEL_LINES, FILTER_LABEL_LINES_LARGE } from '../constants';
import { styles } from './FilterButton.styles';

type FilterButtonProps = {
  label: string;
  icon?: IconName | IconSpec;
  /** The icon's category colour; the theme's text colour when absent. */
  color?: CategoryColor;
  onPress: () => void;
};

/** The one button above the notes: what is filtered right now, and a chevron. It opens the filter sheet. */
export const FilterButton = ({ label, icon, color, onPress }: FilterButtonProps) => {
  const t = useT();
  const { colors, scheme } = useTheme();
  const { isLarge } = useTextScale();
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={t('notes.filter.button', { label })}
      style={[styles.button, { backgroundColor: colors.cardPressed }]}>
      {icon ? <Icon name={icon} size={FILTER_ICON_SIZE} tint={color ? categoryColor(color, scheme) : undefined} /> : null}
      <Text variant="callout" numberOfLines={isLarge ? FILTER_LABEL_LINES_LARGE : FILTER_LABEL_LINES} style={styles.label}>
        {label}
      </Text>
      <Icon name="chevron-down" size={FILTER_ICON_SIZE} color="textMuted" />
    </Pressable>
  );
};
