import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';
import { space, useTheme } from '@/theme';

import { NoteActionButton } from './NoteActionButton';
import { styles } from './NoteActions.styles';

type NoteActionsProps = {
  pinned: boolean;
  archived: boolean;
  onTogglePin: () => void;
  onToggleArchive: () => void;
  onDelete: () => void;
  onMakeReminder: () => void;
};

/**
 * The editor's bottom row: Pin / Unpin, Make reminder, Archive / Unarchive and Delete. An archived note
 * offers neither Pin nor Make reminder.
 */
export const NoteActions = ({ pinned, archived, onTogglePin, onToggleArchive, onDelete, onMakeReminder }: NoteActionsProps) => {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.bar,
        { borderTopColor: colors.separator, backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, space.sm) },
      ]}>
      {archived ? null : (
        <NoteActionButton icon="pin" label={t(pinned ? 'notes.unpin' : 'notes.pin')} onPress={onTogglePin} />
      )}
      {archived ? null : (
        <NoteActionButton
          icon="bell"
          label={t('notes.reminderAction')}
          a11yLabel={t('notes.makeReminder')}
          onPress={onMakeReminder}
        />
      )}
      <NoteActionButton icon="archive" label={t(archived ? 'notes.unarchive' : 'notes.archive')} onPress={onToggleArchive} />
      <NoteActionButton icon="trash" label={t('actions.delete')} color="overdue" onPress={onDelete} />
    </View>
  );
};
