import { Stack } from 'expo-router';
import { memo } from 'react';

import { DoneHeaderButton } from './DoneHeaderButton';
import { NoteMoreButton } from './NoteMoreButton';

type NoteHeaderProps = { action: 'done' | 'more'; onDone: () => void; onMore: () => void };

/**
 * The editor's header options: Done or More on the right, as the container decides (Done while the keyboard is
 * up). Memoized, so typing (which re-renders the screen) does not hand the navigator new options on every keystroke.
 */
export const NoteHeader = memo(({ action, onDone, onMore }: NoteHeaderProps) => (
  <Stack.Screen
    options={{
      headerRight: () =>
        action === 'done' ? <DoneHeaderButton onPress={onDone} /> : <NoteMoreButton onPress={onMore} />,
    }}
  />
));
NoteHeader.displayName = 'NoteHeader';
