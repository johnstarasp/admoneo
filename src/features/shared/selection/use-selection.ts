import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, AppState, BackHandler } from 'react-native';

import { haptics } from '@/features/shared/haptics';

export type Selection = {
  active: boolean;
  selected: ReadonlySet<string>;
  count: number;
  /** Enters selection, optionally with one id already selected. */
  start: (id?: string) => void;
  toggle: (id: string) => void;
  setMany: (ids: readonly string[], on: boolean) => void;
  /** Every visible id is selected (false when none is visible). */
  allSelected: boolean;
  exit: () => void;
};

const EMPTY: ReadonlySet<string> = new Set();

/**
 * Selection mode for one list. Ids that leave `visibleIds` (a filter, a search, a sync delete, a
 * pending delete) drop out of the selection. It ends on Android back and when the app goes to the
 * background; screens end it on blur (`useExitOnBlur`).
 */
export const useSelection = (visibleIds: readonly string[]): Selection => {
  const { t } = useTranslation();
  const [active, setActive] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(EMPTY);

  const visible = useMemo(() => new Set(visibleIds), [visibleIds]);
  const selected = useMemo(() => {
    if ([...picked].every((id) => visible.has(id))) return picked;
    return new Set([...picked].filter((id) => visible.has(id)));
  }, [picked, visible]);
  const count = selected.size;

  const start = useCallback((id?: string) => {
    haptics.light();
    setActive(true);
    setPicked(new Set(id === undefined ? [] : [id]));
  }, []);
  const exit = useCallback(() => {
    setActive(false);
    setPicked(new Set());
  }, []);
  const toggle = useCallback((id: string) => {
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);
  const setMany = useCallback((ids: readonly string[], on: boolean) => {
    setPicked((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });
  }, []);

  useEffect(() => {
    if (!active) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      exit();
      return true;
    });
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'background') exit();
    });
    return () => {
      back.remove();
      app.remove();
    };
  }, [active, exit]);

  const announced = useRef<number | null>(null);
  useEffect(() => {
    if (!active) {
      announced.current = null;
      return;
    }
    if (announced.current === count) return;
    announced.current = count;
    AccessibilityInfo.announceForAccessibility(t('selection.count', { count }));
  }, [active, count, t]);

  const allSelected = visible.size > 0 && [...visible].every((id) => selected.has(id));
  return { active, selected, count, start, toggle, setMany, allSelected, exit };
};
