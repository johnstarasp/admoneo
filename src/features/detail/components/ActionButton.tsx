import type { Ref } from 'react';
import type { HostInstance } from 'react-native';

import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';

import { styles } from '../ReminderDetailScreen.styles';

type ActionButtonProps = {
  label: string;
  onPress: () => void;
  tone: 'primary' | 'plain' | 'destructive';
  hint?: string;
  ref?: Ref<HostInstance>;
  testID?: string;
};

/** A full-width detail action: filled (primary), plain, or red (destructive). */
export const ActionButton = ({ label, onPress, tone, hint, ref, testID }: ActionButtonProps) => {
  const { colors } = useTheme();
  return (
    <Pressable
      ref={ref}
      testID={testID}
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityHint={hint}
      style={[styles.action, tone === 'primary' && { backgroundColor: colors.tint }]}>
      <Text
        variant="headline"
        color={tone === 'primary' ? 'onTint' : tone === 'destructive' ? 'overdue' : 'text'}
        style={styles.actionLabel}>
        {label}
      </Text>
    </Pressable>
  );
};
