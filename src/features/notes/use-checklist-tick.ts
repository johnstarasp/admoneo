import { useCallback, useLayoutEffect, useRef, useState } from 'react';

import { tickOutcome } from '@/domain/checklist';
import type { ChecklistItem } from '@/domain/notes';
import { haptics } from '@/features/shared/haptics';

/**
 * Ticking a checklist item: toggles it, remembers the item just ticked (its strike-through sweeps in), and when that
 * was the last open item bumps `pulseKey` (the title pulses) with a success haptic.
 */
export const useChecklistTick = (items: ChecklistItem[], toggleItem: (id: string) => void) => {
  const [tickedId, setTickedId] = useState<string | null>(null);
  const [pulseKey, setPulseKey] = useState(0);
  // Read at tap time, so `toggle` stays stable and typing in one item does not re-render the others.
  const itemsRef = useRef(items);
  useLayoutEffect(() => {
    itemsRef.current = items;
  });

  const toggle = useCallback(
    (id: string) => {
      const outcome = tickOutcome(itemsRef.current, id);
      if (outcome === 'tick' || outcome === 'last') setTickedId(id);
      if (outcome === 'last') {
        haptics.success();
        setPulseKey((k) => k + 1);
      }
      toggleItem(id);
    },
    [toggleItem],
  );

  return { toggle, tickedId, pulseKey };
};
