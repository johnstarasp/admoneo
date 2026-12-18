import { useCallback, useMemo } from 'react';

import { isMissed } from '@/domain/history';
import type { HomeItem } from '@/domain/home';
import { openReminder } from '@/features/home/home-navigation';
import { haptics } from '@/features/shared/haptics';
import { showAlert } from '@/features/shared/prompts';
import { countBucket } from '@/features/shared/selection/count-bucket';
import type { SelectionBarAction } from '@/features/shared/selection/selection-bar-action';
import type { SelectionHeader } from '@/features/shared/selection/selection-header';
import { commitCurrent, showUndo } from '@/features/shared/selection/undo-store';
import { useExitOnBlur } from '@/features/shared/selection/use-exit-on-blur';
import { useSelection } from '@/features/shared/selection/use-selection';
import { useT } from '@/i18n';
import { analytics } from '@/services/analytics';
import { useServices } from '@/services/app-services';
import { telemetry } from '@/services/telemetry';

import type { HistoryDay } from './use-history-view-model';

const noop = () => undefined;

export type HistorySelection = {
  selecting: boolean;
  selected: ReadonlySet<string>;
  header: SelectionHeader;
  actions: SelectionBarAction[];
  onRowPress: (item: HomeItem) => void;
  onRowLongPress: (item: HomeItem) => void;
  /** A day header's Select all / Deselect all. */
  dayAction: (ids: readonly string[]) => { label: string; onPress: () => void } | undefined;
};

/** History's selection mode: Mark done (missed entries) and Delete from History, with confirm and Undo. */
export const useHistorySelection = (days: HistoryDay[], now: number): HistorySelection => {
  const { service } = useServices();
  const t = useT();
  const items = useMemo(() => days.flatMap((d) => d.items), [days]);
  const visibleIds = useMemo(() => items.map((i) => i.occurrence.id), [items]);
  const byId = useMemo(() => new Map(items.map((i) => [i.occurrence.id, i])), [items]);
  const sel = useSelection(visibleIds);
  const { active, selected, count, start, toggle, setMany, allSelected, exit } = sel;
  useExitOnBlur(exit);

  const missedIds = useMemo(
    () => [...selected].filter((id) => {
      const item = byId.get(id);
      return item !== undefined && isMissed(item.occurrence, now);
    }),
    [selected, byId, now],
  );

  const markDone = useCallback(async () => {
    const ids = missedIds;
    commitCurrent();
    exit();
    haptics.success();
    analytics.event('bulk_action', { screen: 'history', action: 'done', count: countBucket(ids.length) });
    try {
      const snapshot = await service.markDoneMany(ids);
      showUndo({
        message: t('selection.doneToast', { count: ids.length }),
        hiddenIds: new Set(),
        undo: () => {
          analytics.event('bulk_undo', { screen: 'history', action: 'done' });
          return service.restore(snapshot);
        },
        commit: noop,
      });
    } catch (e: unknown) {
      telemetry.captureException(e, { op: 'history.bulk.done' });
    }
  }, [missedIds, exit, service, t]);

  const remove = useCallback(() => {
    const ids = [...selected];
    showAlert(t('selection.deleteHistoryTitle', { count: ids.length }), t('selection.deleteHistoryBody'), [
      { text: t('actions.cancel'), style: 'cancel' },
      {
        text: t('selection.delete'),
        style: 'destructive',
        onPress: () => {
          commitCurrent();
          exit();
          haptics.light();
          analytics.event('bulk_action', { screen: 'history', action: 'delete', count: countBucket(ids.length) });
          showUndo({
            message: t('selection.deleted', { count: ids.length }),
            hiddenIds: new Set(ids),
            undo: () => analytics.event('bulk_undo', { screen: 'history', action: 'delete' }),
            commit: () => service.deleteHistoryEntries(ids),
          });
        },
      },
    ]);
  }, [selected, exit, service, t]);

  const actions = useMemo<SelectionBarAction[]>(() => {
    const none = count === 0;
    const list: SelectionBarAction[] = [];
    if (missedIds.length > 0) {
      list.push({ key: 'done', label: t('selection.markDone'), icon: 'check', onPress: () => void markDone() });
    }
    list.push({
      key: 'delete',
      label: t('selection.deleteFromHistory'),
      icon: 'trash',
      destructive: true,
      disabled: none,
      onPress: remove,
    });
    return list;
  }, [count, missedIds.length, markDone, remove, t]);

  const onRowPress = useCallback(
    (item: HomeItem) => (active ? toggle(item.occurrence.id) : openReminder(item)),
    [active, toggle],
  );
  const onRowLongPress = useCallback(
    (item: HomeItem) => (active ? toggle(item.occurrence.id) : start(item.occurrence.id)),
    [active, toggle, start],
  );
  const dayAction = useCallback(
    (ids: readonly string[]) => {
      if (!active) return undefined;
      const all = ids.length > 0 && ids.every((id) => selected.has(id));
      return { label: t(all ? 'selection.deselectAll' : 'selection.selectAll'), onPress: () => setMany(ids, !all) };
    },
    [active, selected, setMany, t],
  );

  const header: SelectionHeader = {
    canSelect: visibleIds.length > 0,
    selecting: active,
    title: t('selection.count', { count }),
    allSelected,
    onSelect: () => start(),
    onCancel: exit,
    onToggleAll: () => setMany(visibleIds, !allSelected),
  };

  return { selecting: active, selected, header, actions, onRowPress, onRowLongPress, dayAction };
};
