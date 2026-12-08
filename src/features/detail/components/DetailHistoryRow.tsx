import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';

import { styles } from '../ReminderDetailScreen.styles';

export type DetailHistoryRowData = { id: string; when: string; text: string; isDone: boolean };

type DetailHistoryRowProps = { row: DetailHistoryRowData; isLast: boolean };

/** One past occurrence of this reminder: when, and what happened. */
export const DetailHistoryRow = ({ row, isLast }: DetailHistoryRowProps) => {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${row.when}, ${row.text}`}
      style={[
        styles.historyRow,
        !isLast && { borderBottomColor: colors.separator, borderBottomWidth: StyleSheet.hairlineWidth },
      ]}>
      <Text variant="body">{row.when}</Text>
      <Text variant="callout" color={row.isDone ? 'done' : 'textMuted'}>
        {row.text}
      </Text>
    </View>
  );
};
