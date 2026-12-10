import { useMemo, useRef } from 'react';
import type { SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';

/** The rows of one list that share "only one open at a time". Stable identity. */
export type SwipeGroup = {
  /** A row is opening: any other open row closes. */
  willOpen: (row: SwipeableMethods) => void;
  /** A row closed (by a tap, a swipe back, or an action). */
  closed: (row: SwipeableMethods) => void;
  /** Close whichever row is open (the list started scrolling). */
  closeOpen: () => void;
};

export const useSwipeGroup = (): SwipeGroup => {
  const open = useRef<SwipeableMethods | null>(null);
  return useMemo(
    () => ({
      willOpen: (row) => {
        if (open.current && open.current !== row) open.current.close();
        open.current = row;
      },
      closed: (row) => {
        if (open.current === row) open.current = null;
      },
      closeOpen: () => {
        open.current?.close();
        open.current = null;
      },
    }),
    [],
  );
};
