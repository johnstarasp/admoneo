import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';

import type { NoteReminderRowData } from '../note-reminder-rows';
import { styles } from './NoteReminderRow.styles';

type NoteReminderRowProps = { row: NoteReminderRowData; isLast: boolean; onPress: (id: string) => void };

/** One reminder made from the note: its title and state ("Upcoming · Thu, Dec 10, 18:00"); opens its detail. */
export const NoteReminderRow = ({ row, isLast, onPress }: NoteReminderRowProps) => {
  const { colors } = useTheme();
  return (
    <Pressable
      testID="note-reminder-row"
      onPress={() => onPress(row.id)}
      accessibilityLabel={`${row.title}, ${row.stateLabel}`}
      style={[styles.row, !isLast && { borderBottomColor: colors.separator, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      <View style={styles.text}>
        <Text variant="body">{row.title}</Text>
        <Text variant="callout" color={row.stateColor}>
          {row.stateLabel}
        </Text>
      </View>
      <Icon name="bell" size={18} color="textMuted" />
    </Pressable>
  );
};
