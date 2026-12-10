import { useTheme } from '@/theme';

import { PROMPT_TONE_COLOR } from './constants';
import type { PromptDialogTone } from './prompt-dialog-button';
import { Pressable } from './Pressable';
import { styles } from './PromptDialogButton.styles';
import { Text } from './Text';

type PromptDialogButtonProps = {
  testID: string;
  label: string;
  tone: PromptDialogTone;
  /** Side by side with another (it takes half the row), or stacked (full width). */
  inRow: boolean;
  onPress: () => void;
};

/** A prompt dialog's button: a soft filled shape; the action in the tint, Delete in red, Cancel muted. */
export const PromptDialogButton = ({ testID, label, tone, inRow, onPress }: PromptDialogButtonProps) => {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityLabel={label}
      style={[styles.button, inRow ? styles.inRow : null, { backgroundColor: colors.background }]}>
      <Text variant="headline" color={PROMPT_TONE_COLOR[tone]} style={styles.label}>
        {label}
      </Text>
    </Pressable>
  );
};
