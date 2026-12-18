import { memo } from 'react';
import { View } from 'react-native';

import { Icon } from '@/components/Icon';
import { useTheme } from '@/theme';

import { styles } from './SelectionCheckbox.styles';

/** The round mark a row shows while selecting. Decorative: the row carries the checked state. */
export const SelectionCheckbox = memo(({ checked }: { checked: boolean }) => {
  const { colors } = useTheme();
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[
        styles.box,
        checked
          ? { backgroundColor: colors.tint, borderColor: colors.tint }
          : { borderColor: colors.textMuted },
      ]}>
      {checked ? (
        <View testID="selection-check">
          <Icon name="check" size={14} color="onTint" fixedSize />
        </View>
      ) : null}
    </View>
  );
});
SelectionCheckbox.displayName = 'SelectionCheckbox';
