import { useTheme } from '@/theme';

import { Pressable } from './Pressable';
import { styles } from './SheetCancelButton.styles';
import { Text } from './Text';

type SheetCancelButtonProps = { testID: string; label: string; onPress: () => void };

/** An action sheet's full-width Cancel under its rows. */
export const SheetCancelButton = ({ testID, label, onPress }: SheetCancelButtonProps) => {
  const { colors } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityLabel={label} style={[styles.button, { backgroundColor: colors.card }]}>
      <Text variant="headline" color="tint" style={styles.label}>
        {label}
      </Text>
    </Pressable>
  );
};
