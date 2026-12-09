import { View } from 'react-native';

import { Card } from '@/components/Card';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';

import type { NoteReminderRowData } from '../note-reminder-rows';
import { NoteReminderRow } from './NoteReminderRow';
import { styles } from './NoteRemindersSection.styles';

type NoteRemindersSectionProps = { rows: NoteReminderRowData[]; onOpenReminder: (id: string) => void };

/** The reminders made from this note, newest first; nothing at all when there are none. */
export const NoteRemindersSection = ({ rows, onOpenReminder }: NoteRemindersSectionProps) => {
  const t = useT();
  if (rows.length === 0) return null;
  return (
    <View style={styles.section}>
      <Text variant="overline" color="textMuted" accessibilityRole="header">
        {t('notes.reminders')}
      </Text>
      <Card style={styles.card}>
        {rows.map((row, i) => (
          <NoteReminderRow key={row.id} row={row} isLast={i === rows.length - 1} onPress={onOpenReminder} />
        ))}
      </Card>
    </View>
  );
};
