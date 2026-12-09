import { useNavigation } from 'expo-router';
import { useCallback, useEffect, useRef, type ComponentRef } from 'react';
import { Keyboard, View, type TextInput } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';

import { useFocusAfterTransition } from '@/features/edit/use-focus-after-transition';
import { useTheme } from '@/theme';

import { NoteNotFound } from './components/NoteNotFound';
import { closeNote } from './notes-navigation';
import { NoteScreen } from './NoteScreen';
import { styles } from './NoteScreen.styles';
import { useNoteViewModel } from './use-note-view-model';

type NoteScreenContainerProps = { noteId: string };

/**
 * The note editor's behaviour: the view model, saving on blur / leaving (and dropping a note left empty),
 * title focus for a new note, and Done in the header while the keyboard is up.
 */
export const NoteScreenContainer = ({ noteId }: NoteScreenContainerProps) => {
  const vm = useNoteViewModel(noteId);
  const { colors } = useTheme();
  const navigation = useNavigation();
  const keyboardVisible = useKeyboardState((s) => s.isVisible);
  const titleRef = useRef<ComponentRef<typeof TextInput>>(null);
  const bodyRef = useRef<ComponentRef<typeof TextInput>>(null);

  useFocusAfterTransition(titleRef, vm.status === 'ready' && vm.isNew);

  // Leaving (the route is removed) saves what was typed and drops the note if it is still empty; blur saves.
  const { flush, leave } = vm;
  const latest = useRef({ flush, leave });
  useEffect(() => {
    latest.current = { flush, leave };
  });
  useEffect(() => {
    const offRemoved = navigation.addListener('removed', () => void latest.current.leave());
    const offBlur = navigation.addListener('blur', () => void latest.current.flush());
    return () => {
      offBlur();
      // `removed` arrives after the screen has unmounted: stay subscribed until the next microtask.
      queueMicrotask(offRemoved);
    };
  }, [navigation]);

  const onSubmitTitle = useCallback(() => bodyRef.current?.focus(), []);
  const onDone = useCallback(() => Keyboard.dismiss(), []);

  if (vm.status === 'notFound') return <NoteNotFound onBack={closeNote} />;
  if (vm.status === 'loading') return <View style={[styles.fill, { backgroundColor: colors.background }]} />;

  return (
    <NoteScreen
      title={vm.title}
      body={vm.body}
      titleRef={titleRef}
      bodyRef={bodyRef}
      onSubmitTitle={onSubmitTitle}
      onChangeTitle={vm.setTitle}
      onChangeBody={vm.setBody}
      keyboardVisible={keyboardVisible}
      onDone={onDone}
      categories={vm.categories}
      category={vm.category}
      onChangeCategory={vm.setCategory}
      pinned={vm.pinned}
      archived={vm.archived}
      onTogglePin={vm.togglePin}
      onToggleArchive={vm.toggleArchive}
      onDelete={vm.deleteNote}
    />
  );
};
