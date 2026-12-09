import { View, type AccessibilityActionEvent, type AccessibilityActionInfo } from 'react-native';

import type { IconSpec } from '@/components/icons';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { CategoryColor } from '@/domain/notes';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { categoryColor } from '@/theme/category-colors';

import { DRAG_DELAY_MS, DRAG_ICON_SIZE } from '../constants';
import { styles } from './CategoryListRow.styles';
import { LIST_ICON_SIZE, NAME_MAX_FONT_SCALE } from './constants';

type CategoryListRowProps = {
  testID: string;
  name: string;
  color: CategoryColor;
  icon: IconSpec;
  accessibilityActions: AccessibilityActionInfo[];
  onAccessibilityAction: (e: AccessibilityActionEvent) => void;
  onPress: () => void;
  /** Starts a drag from the handle. */
  onDragStart: () => void;
};

/**
 * One category in the manage list: coloured icon, name (wraps, centred against the icon), and a drag handle. Tap to edit.
 */
export const CategoryListRow = ({
  testID,
  name,
  color,
  icon,
  accessibilityActions,
  onAccessibilityAction,
  onPress,
  onDragStart,
}: CategoryListRowProps) => {
  const t = useT();
  const { colors, scheme, shadows } = useTheme();
  const tint = categoryColor(color, scheme);
  return (
    <View testID={testID} style={[styles.card, { backgroundColor: colors.card }, shadows.card]}>
      <Pressable
        onPress={onPress}
        accessibilityLabel={name}
        accessibilityHint={t('categories.edit')}
        accessibilityActions={accessibilityActions}
        onAccessibilityAction={onAccessibilityAction}
        testID="category-row-main"
        style={styles.main}>
        <Icon name={icon} size={LIST_ICON_SIZE} tint={tint} />
        <Text variant="headline" maxFontSizeMultiplier={NAME_MAX_FONT_SCALE} style={styles.name}>
          {name}
        </Text>
      </Pressable>
      <Pressable onLongPress={onDragStart} delayLongPress={DRAG_DELAY_MS} accessibilityLabel={t('notes.reorder')} style={styles.handle}>
        <Icon name="drag" size={DRAG_ICON_SIZE} color="textMuted" />
      </Pressable>
    </View>
  );
};
