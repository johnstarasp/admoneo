import { memo } from 'react';

import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { ColorRole } from '@/theme';
import { useTheme } from '@/theme';

import { styles } from './EditorButton.styles';

type EditorButtonProps = {
  label: string;
  variant: 'primary' | 'secondary' | 'destructive';
  disabled?: boolean;
  onPress: () => void;
};

/** A full-width button of the category editor: Save (filled), Cancel (plain) and Delete (red text). */
export const EditorButton = memo(({ label, variant, disabled = false, onPress }: EditorButtonProps) => {
  const { colors } = useTheme();
  const filled = variant === 'primary';
  const textColor: ColorRole = filled ? 'onTint' : variant === 'destructive' ? 'overdue' : 'tint';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={[styles.button, filled ? { backgroundColor: colors.tint } : null, disabled ? styles.disabled : null]}>
      <Text variant="headline" color={textColor}>
        {label}
      </Text>
    </Pressable>
  );
});
EditorButton.displayName = 'EditorButton';
