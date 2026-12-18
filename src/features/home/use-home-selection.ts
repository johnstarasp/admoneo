import { useCallback, useMemo } from 'react';

import type { HomeItem } from '@/domain/home';
import { haptics } from '@/features/shared/haptics';
import { showAlert } from '@/features/shared/prompts';
import { countBucket } from '@/features/shared/selection/count-bucket';
import type { SelectionBarAction } from '@/features/shared/selection/selection-bar-action';
import type { SelectionHeader } from '@/features/shared/selection/selection-header';
import { commitCurrent, showUndo } from '@/features/shared/selection/undo-store';
import { useExitOnBlur } from '@/features/shared/selection/use-exit-on-blur';
import { useSelection } from '@/features/shared/selection/use-selection';
import { useT } from '@/i18n';
import type { BulkAction } from '@/services/analytics';
import { analytics } from '@/services/analytics';
import { useServices } from '@/services/app-services';
import type { ReminderSnapshot } from '@/services/reminder-service';
import { telemetry } from '@/services/telemetry';

import { openReminder } from './home-navigation';

const noop = () => undefined;

export type HomeSelection = {
  selecting: boolean;
  selected: ReadonlySet<string>;
  header: SelectionHeader;
  actions: SelectionBarAction[];
  onRowPress: (item: HomeItem) => void;
  onRowLongPress: (item: HomeItem) => void;
  /** A section header's Select all / Deselect all. */
  sectionAction: (ids: readonly string[]) => { label: string; onPress: () => void } | undefined;
};

/** Home's selection mode: Done, Snooze and Delete for many reminders, with confirm and Undo. */
export const useHomeSelection = (items: HomeItem[], onDone: () => void): HomeSelection => {
  const { service } = useServices();
  const t = useT();
  const visibleIds = useMemo(() => items.map((i) => i.occurrence.id), [items]);
  const byId = useMemo(() => new Map(items.map((i) => [i.occurrence.id, i])), [items]);
  const { active, selected, count, start, toggle, setMany, allSelected, exit } = useSelection(visibleIds);
  useExitOnBlur(exit);

  const picked = useMemo(
    () => [...selected].map((id) => byId.get(id)).filter((i): i is HomeItem => i !== undefined),
    [selected, byId],
  );
  const canSnooze = picked.some((i) => i.occurrence.status === 'pending' && i.reminder.status === 'active');

  /** Done / Snooze: applied now, reverted on Undo. */
  const revertible = useCallback(
    async (action: Extract<BulkAction, 'done' | 'snooze'>, ids: string[], run: (ids: string[]) => Promise<ReminderSnapshot>) => {
      commitCurrent();
      exit();
      analytics.event('bulk_action', { screen: 'home', action, count: countBucket(ids.length) });
      try {
        const snapshot = await run(ids);
        showUndo({
          message: t(action === 'done' ? 'selection.doneToast' : 'selection.snoozed', { count: ids.length }),
          hiddenIds: new Set(),
          undo: () => {
            analytics.event('bulk_undo', { screen: 'home', action });
            return service.restore(snapshot);
          },
          commit: noop,
        });
      } catch (e: unknown) {
        telemetry.captureException(e, { op: `home.bulk.${action}` });
      }
    },
    [exit, service, t],
  );

  const done = useCallback(() => {
    const ids = picked.filter((i) => i.occurrence.status !== 'done').map((i) => i.occurrence.id);
    haptics.success();
    onDone();
    void revertible('done', ids, (x) => service.markDoneMany(x));
  }, [picked, onDone, revertible, service]);

  const snooze = useCallback(() => {
    const ids = picked
      .filter((i) => i.occurrence.status === 'pending' && i.reminder.status === 'active')
      .map((i) => i.occurrence.id);
    haptics.light();
    void revertible('snooze', ids, (x) => service.snoozeMany(x));
  }, [picked, revertible, service]);

  const remove = useCallback(() => {
    const occIds = picked.map((i) => i.occurrence.id);
    const reminderIds = [...new Set(picked.map((i) => i.reminder.id))];
    showAlert(t('selection.deleteRemindersTitle', { count: reminderIds.length }), t('selection.deleteRemindersBody'), [
      { text: t('actions.cancel'), style: 'cancel' },
      {
        text: t('selection.delete'),
        style: 'destructive',
        onPress: () => {
          commitCurrent();
          exit();
          haptics.light();
          analytics.event('bulk_action', { screen: 'home', action: 'delete', count: countBucket(reminderIds.length) });
          showUndo({
            message: t('selection.deleted', { count: reminderIds.length }),
            hiddenIds: new Set(occIds),
            undo: () => analytics.event('bulk_undo', { screen: 'home', action: 'delete' }),
            commit: () => service.deleteReminders(reminderIds),
          });
        },
      },
    ]);
  }, [picked, exit, service, t]);

  const actions = useMemo<SelectionBarAction[]>(() => {
    const none = count === 0;
    const list: SelectionBarAction[] = [
      { key: 'done', label: t('selection.done'), icon: 'check', disabled: none, onPress: done },
    ];
    if (canSnooze) list.push({ key: 'snooze', label: t('selection.snooze'), icon: 'snooze', onPress: snooze });
    list.push({ key: 'delete', label: t('selection.delete'), icon: 'trash', destructive: true, disabled: none, onPress: remove });
    return list;
  }, [count, canSnooze, done, snooze, remove, t]);

  const onRowPress = useCallback(
    (item: HomeItem) => (active ? toggle(item.occurrence.id) : openReminder(item)),
    [active, toggle],
  );
  const onRowLongPress = useCallback(
    (item: HomeItem) => (active ? toggle(item.occurrence.id) : start(item.occurrence.id)),
    [active, toggle, start],
  );
  const sectionAction = useCallback(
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

  return { selecting: active, selected, header, actions, onRowPress, onRowLongPress, sectionAction };
};
