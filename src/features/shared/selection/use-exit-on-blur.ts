import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

/** Ends selection when the screen loses focus (another tab, a pushed screen). */
export const useExitOnBlur = (exit: () => void): void => {
  useFocusEffect(useCallback(() => exit, [exit]));
};
