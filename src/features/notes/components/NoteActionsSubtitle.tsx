import { View } from 'react-native';

import type { IconSpec } from '@/components/icons';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import type { CategoryColor } from '@/domain/notes';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { categoryColor } from '@/theme/category-colors';

import { ROW_ICON_SIZE } from '../constants';
import { styles } from './NoteActionsSubtitle.styles';

type NoteActionsSubtitleProps = {
  /** The category's name, or "No category". */
  categoryName: string;
  categoryIcon: IconSpec | null;
  categoryColor: CategoryColor | null;
  /** Done / total of a checklist's items, or null. */
  progress: { done: number; total: number } | null;
};

/** The note actions sheet's muted line under the title: the category (icon in its colour) · checklist progress. */
export const NoteActionsSubtitle = ({ categoryName, categoryIcon, categoryColor: color, progress }: NoteActionsSubtitleProps) => {
  const t = useT();
  const { scheme } = useTheme();
  const text = progress ? `${categoryName} · ${progress.done}/${progress.total}` : categoryName;
  const label = progress ? `${categoryName}, ${t('notes.progressA11y', progress)}` : categoryName;
  return (
    <View style={styles.line}>
      {categoryIcon ? (
        <Icon name={categoryIcon} size={ROW_ICON_SIZE} color="textMuted" tint={color ? categoryColor(color, scheme) : undefined} />
      ) : null}
      <Text variant="callout" color="textMuted" accessibilityLabel={label} style={styles.text}>
        {text}
      </Text>
    </View>
  );
};
