import { View, type AccessibilityActionEvent, type AccessibilityActionInfo } from 'react-native';
import type { GestureType } from 'react-native-gesture-handler';

import type { IconSpec } from '@/components/icons';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { CategoryColor } from '@/domain/notes';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { categoryColor } from '@/theme/category-colors';

import { DragHandle } from '../components/DragHandle';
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
  /** The hold on the handle that lifts the row (useHandleDragHold). */
  dragHold?: GestureType;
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
  dragHold,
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
      {dragHold ? <DragHandle hold={dragHold} /> : null}
    </View>
  );
};
