import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { useTheme } from '@/theme';

import { styles } from './RepeatPicker.styles';

type StepButtonProps = { icon: 'plus' | 'minus'; label: string; disabled: boolean; onPress: () => void };

/** − / + around the "every N days" value. */
export const StepButton = ({ icon, label, disabled, onPress }: StepButtonProps) => {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={[styles.step, { backgroundColor: colors.background, opacity: disabled ? 0.4 : 1 }]}>
      <Icon name={icon} size={18} color="text" />
    </Pressable>
  );
};
