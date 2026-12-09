import { Stack } from 'expo-router';
import { memo } from 'react';

import { useT } from '@/i18n';
import { useTextScale } from '@/theme/useTextScale';

import { DoneHeaderButton } from './DoneHeaderButton';
import { HeaderTextButton } from './HeaderTextButton';
import { NewNoteHeaderActions } from './NewNoteHeaderActions';
import { NoteMoreButton } from './NoteMoreButton';

type NoteHeaderProps = {
  /** `done` / `more`: a stored note (Done while the keyboard is up). `save`: a new note, Cancel and Save. */
  action: 'done' | 'more' | 'save';
  onDone: () => void;
  onMore: () => void;
  onCancel: () => void;
  onSave: () => void;
  canSave: boolean;
};

/**
 * The editor's header options: Done or More on the right, as the container decides; a new note has Cancel on
 * the left and More + Save on the right (no title at large text). Memoized, so typing (which re-renders the screen) does not hand the
 * navigator new options on every keystroke.
 */
export const NoteHeader = memo(({ action, onDone, onMore, onCancel, onSave, canSave }: NoteHeaderProps) => {
  const t = useT();
  const { isLarge } = useTextScale();
  if (action === 'save') {
    return (
      <Stack.Screen
        options={{
          // At large text, Cancel and Save leave no room for "New note": it would be cut mid-word, so it goes.
          ...(isLarge ? { title: '' } : null),
          headerLeft: () => <HeaderTextButton label={t('actions.cancel')} onPress={onCancel} leading />,
          headerRight: () => <NewNoteHeaderActions canSave={canSave} onSave={onSave} onMore={onMore} />,
        }}
      />
    );
  }
  return (
    <Stack.Screen
      options={{
        headerRight: () =>
          action === 'done' ? <DoneHeaderButton onPress={onDone} /> : <NoteMoreButton onPress={onMore} />,
      }}
    />
  );
});
NoteHeader.displayName = 'NoteHeader';
