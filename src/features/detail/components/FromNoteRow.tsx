import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';

import { styles } from '../ReminderDetailScreen.styles';

type FromNoteRowProps = { title: string; onPress: () => void };

/** "From note: Groceries": the note this reminder was made from; opens it. */
export const FromNoteRow = ({ title, onPress }: FromNoteRowProps) => {
  const t = useT();
  const label = t('detail.fromNote', { title });
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} style={styles.fact}>
      <Icon name="note" size={18} color="tint" />
      <Text variant="body" color="tint" style={styles.factText}>
        {label}
      </Text>
    </Pressable>
  );
};
