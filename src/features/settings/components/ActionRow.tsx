import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { ColorRole } from '@/theme';

import { styles } from './AccountSection.styles';

export const ActionRow = ({
  label,
  color,
  disabled,
  onPress,
}: {
  label: string;
  color: ColorRole;
  disabled: boolean;
  onPress: () => void;
}) => {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={[styles.row, disabled ? styles.disabled : null]}>
      <Text variant="body" color={color}>
        {label}
      </Text>
    </Pressable>
  );
};
