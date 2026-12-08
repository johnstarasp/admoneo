import { useNavigation } from 'expo-router';
import { useEffect, type ComponentRef, type RefObject } from 'react';
import { TextInput } from 'react-native';

import { TITLE_FOCUS_FALLBACK_MS } from './constants';

type TransitionEndEvent = { data?: { closing?: boolean } };
type TransitionListener = (type: 'transitionEnd', cb: (e: TransitionEndEvent) => void) => () => void;

/**
 * Focuses the title once the sheet has finished sliding in. `autoFocus` focused it mid-animation: the
 * keyboard scroll was measured against a moving sheet (the form opened scrolled past the title) and the
 * first typed key could be lost.
 */
export const useFocusAfterTransition = (ref: RefObject<ComponentRef<typeof TextInput> | null>, enabled: boolean): void => {
  const navigation = useNavigation();
  useEffect(() => {
    if (!enabled) return;
    let done = false;
    const focus = () => {
      if (done) return;
      done = true;
      // The user already tapped a field (e.g. the note) before the sheet settled: don't pull focus back.
      if (TextInput.State.currentlyFocusedInput()) return;
      ref.current?.focus();
    };
    const addListener = navigation.addListener as unknown as TransitionListener;
    const unsubscribe = addListener('transitionEnd', (e) => {
      if (!e.data?.closing) focus();
    });
    const fallback = setTimeout(focus, TITLE_FOCUS_FALLBACK_MS);
    return () => {
      done = true;
      unsubscribe();
      clearTimeout(fallback);
    };
  }, [enabled, navigation, ref]);
};
