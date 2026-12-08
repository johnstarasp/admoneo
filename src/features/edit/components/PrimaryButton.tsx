import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';

import { styles } from '../EditReminderScreen.styles';

type PrimaryButtonProps = { label: string; disabled: boolean; onPress: () => void };

/** The sheet's filled pill button (Add, Save, Done, Close). */
export const PrimaryButton = ({ label, disabled, onPress }: PrimaryButtonProps) => {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={[styles.primary, { backgroundColor: colors.tint, opacity: disabled ? 0.45 : 1 }]}>
      <Text variant="headline" color="onTint" style={styles.primaryLabel}>
        {label}
      </Text>
    </Pressable>
  );
};
