import { memo } from 'react';
import { View } from 'react-native';

import { useT } from '@/i18n';

import { HeaderTextButton } from './HeaderTextButton';
import { NoteMoreButton } from './NoteMoreButton';
import { styles } from './NewNoteHeaderActions.styles';

type NewNoteHeaderActionsProps = { canSave: boolean; onSave: () => void; onMore: () => void };

/** A new note's header right side: More (convert text ↔ checklist) and Save, disabled while the note is empty. */
export const NewNoteHeaderActions = memo(({ canSave, onSave, onMore }: NewNoteHeaderActionsProps) => {
  const t = useT();
  return (
    <View style={styles.row}>
      <NoteMoreButton onPress={onMore} />
      <HeaderTextButton label={t('actions.save')} onPress={onSave} disabled={!canSave} emphasis />
    </View>
  );
});
NewNoteHeaderActions.displayName = 'NewNoteHeaderActions';
