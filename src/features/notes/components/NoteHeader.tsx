import { Stack } from 'expo-router';
import { memo } from 'react';

import { DoneHeaderButton } from './DoneHeaderButton';

type NoteHeaderProps = { keyboardVisible: boolean; onDone: () => void };

/**
 * The editor's header options: Done on the right while the keyboard is up. Memoized, so typing (which
 * re-renders the screen) does not hand the navigator new options on every keystroke.
 */
export const NoteHeader = memo(({ keyboardVisible, onDone }: NoteHeaderProps) => (
  <Stack.Screen options={{ headerRight: keyboardVisible ? () => <DoneHeaderButton onPress={onDone} /> : undefined }} />
));
NoteHeader.displayName = 'NoteHeader';
