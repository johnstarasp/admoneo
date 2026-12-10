import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

type SheetState<T> = { target: T | null; visible: boolean };

/**
 * A sheet that offers choices about one target (a note, the sort). A choice closes the sheet first and runs once the
 * sheet has gone, so what it opens (a confirm, a new screen) never meets the closing sheet: on iOS when the modal
 * reports it was dismissed (`onDismiss`), on Android (which has no such event) right after it closes.
 */
export const useSheetChoice = <T>() => {
  const [state, setState] = useState<SheetState<T>>({ target: null, visible: false });
  const pending = useRef<(() => void) | null>(null);

  const flush = useCallback(() => {
    const run = pending.current;
    pending.current = null;
    run?.();
  }, []);
  // The target stays while the sheet slides away, so its texts do not blank out mid-animation.
  const open = useCallback((target: T) => {
    pending.current = null;
    setState({ target, visible: true });
  }, []);
  const close = useCallback(() => {
    pending.current = null;
    setState((s) => ({ ...s, visible: false }));
  }, []);
  const choose = useCallback((run: () => void) => {
    pending.current = run;
    setState((s) => ({ ...s, visible: false }));
  }, []);

  useEffect(() => {
    if (!state.visible && Platform.OS !== 'ios') flush();
  }, [state, flush]);

  return { target: state.target, visible: state.visible, open, close, choose, onDismiss: flush };
};

export type SheetChoice<T> = ReturnType<typeof useSheetChoice<T>>;
