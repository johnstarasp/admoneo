import { useCallback, useMemo } from 'react';

import type { Note } from '@/domain/notes';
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

const noop = () => undefined;

export type NotesSelection = {
  selecting: boolean;
  selected: ReadonlySet<string>;
  header: SelectionHeader;
  actions: SelectionBarAction[];
  /** Starts selection with this note (the actions sheet's Select). */
  startWith: (note: Note) => void;
  toggle: (id: string) => void;
};

/** Notes' selection mode: Pin / Unpin and Delete for the notes the filter and search show. */
export const useNotesSelection = (shown: Note[]): NotesSelection => {
  const { notes: service } = useServices();
  const t = useT();
  const visibleIds = useMemo(() => shown.map((n) => n.id), [shown]);
  const byId = useMemo(() => new Map(shown.map((n) => [n.id, n])), [shown]);
  const { active, selected, count, start, toggle, setMany, allSelected, exit } = useSelection(visibleIds);
  useExitOnBlur(exit);

  const picked = useMemo(
    () => [...selected].map((id) => byId.get(id)).filter((n): n is Note => n !== undefined),
    [selected, byId],
  );
  // Pin when any selected note that can be pinned is not; otherwise Unpin (when any is pinned).
  const pinTarget: boolean | null = picked.some((n) => !n.archived && !n.pinned)
    ? true
    : picked.some((n) => n.pinned)
      ? false
      : null;

  const setPinned = useCallback(
    async (pinned: boolean) => {
      // Only the notes this changes (an archived note can't be pinned).
      const ids = picked.filter((n) => n.pinned !== pinned && !(pinned && n.archived)).map((n) => n.id);
      const action = pinned ? 'pin' : 'unpin';
      commitCurrent();
      exit();
      haptics.success();
      try {
        const changed = await service.setPinnedMany(ids, pinned);
        analytics.event('bulk_action', { screen: 'notes', action, count: countBucket(changed.length) });
        showUndo({
          message: t(pinned ? 'selection.pinned' : 'selection.unpinned', { count: changed.length }),
          hiddenIds: new Set(),
          undo: async () => {
            analytics.event('bulk_undo', { screen: 'notes', action });
            await service.setPinnedMany(changed, !pinned);
          },
          commit: noop,
        });
      } catch (e: unknown) {
        telemetry.captureException(e, { op: `notes.bulk.${action}` });
      }
    },
    [picked, exit, service, t],
  );

  const remove = useCallback(() => {
    const ids = picked.map((n) => n.id);
    showAlert(t('selection.deleteNotesTitle', { count: ids.length }), t('selection.deleteNotesBody'), [
      { text: t('actions.cancel'), style: 'cancel' },
      {
        text: t('selection.delete'),
        style: 'destructive',
        onPress: () => {
          commitCurrent();
          exit();
          haptics.light();
          analytics.event('bulk_action', { screen: 'notes', action: 'delete', count: countBucket(ids.length) });
          showUndo({
            message: t('selection.deleted', { count: ids.length }),
            hiddenIds: new Set(ids),
            undo: () => analytics.event('bulk_undo', { screen: 'notes', action: 'delete' }),
            commit: () => service.removeMany(ids),
          });
        },
      },
    ]);
  }, [picked, exit, service, t]);

  const actions = useMemo<SelectionBarAction[]>(() => {
    const list: SelectionBarAction[] = [];
    if (pinTarget !== null) {
      list.push({
        key: 'pin',
        label: t(pinTarget ? 'selection.pin' : 'selection.unpin'),
        icon: pinTarget ? 'pin' : 'pin-slash',
        onPress: () => void setPinned(pinTarget),
      });
    }
    list.push({ key: 'delete', label: t('selection.delete'), icon: 'trash', destructive: true, disabled: count === 0, onPress: remove });
    return list;
  }, [pinTarget, count, setPinned, remove, t]);

  const startWith = useCallback((note: Note) => start(note.id), [start]);

  const header: SelectionHeader = {
    canSelect: visibleIds.length > 0,
    selecting: active,
    title: t('selection.count', { count }),
    allSelected,
    onSelect: () => start(),
    onCancel: exit,
    onToggleAll: () => setMany(visibleIds, !allSelected),
  };

  return { selecting: active, selected, header, actions, startWith, toggle };
};
