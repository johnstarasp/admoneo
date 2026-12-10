import { useCallback, useMemo } from 'react';

import type { SheetAction } from '@/components/sheet-action';
import { useSheetChoice } from '@/components/use-sheet-choice';
import { categoryDisplayName, checklistProgress, displayTitle, type Note, type NoteCategory } from '@/domain/notes';
import { haptics } from '@/features/shared/haptics';
import { useT } from '@/i18n';

import { categoryIconSpec } from './constants';
import { noteMenuActions, type NoteActionHandlers, type NoteMenuActionKey } from './note-menu';

/**
 * The Notes screen's one note actions sheet: a long press on a row opens it for that note (with a light tap); a pick
 * closes it and then runs the action (Delete still asks first). Hands NoteActionsSheet plain props.
 */
export const useNoteActionsSheet = (categories: NoteCategory[], handlers: NoteActionHandlers) => {
  const t = useT();
  const { target: note, visible, open: openFor, close, choose, onDismiss } = useSheetChoice<Note>();
  const open = useCallback(
    (n: Note) => {
      haptics.light();
      openFor(n);
    },
    [openFor],
  );

  const menu = useMemo(() => (note ? noteMenuActions(note, t, handlers) : []), [note, t, handlers]);
  const actions = useMemo<SheetAction<NoteMenuActionKey>[]>(
    () => menu.map(({ key, label, icon, destructive }) => ({ key, label, icon, destructive })),
    [menu],
  );
  const onSelect = useCallback(
    (key: NoteMenuActionKey) => {
      const action = menu.find((a) => a.key === key);
      if (action) choose(action.onPress);
    },
    [menu, choose],
  );

  const category = note?.categoryId ? categories.find((c) => c.id === note.categoryId) : undefined;
  const { done, total } = checklistProgress(note?.items ?? []);
  return {
    open,
    sheet: {
      visible,
      title: note ? displayTitle(note) || t('notes.untitled') : '',
      categoryName: category ? categoryDisplayName(category, t) : t('notes.noCategory'),
      categoryIcon: category ? categoryIconSpec(category.icon) : null,
      categoryColor: category?.color ?? null,
      progress: note?.kind === 'checklist' && total > 0 ? { done, total } : null,
      actions,
      onSelect,
      onClose: close,
      onDismiss,
    },
  };
};

export type NoteActionsSheetState = ReturnType<typeof useNoteActionsSheet>['sheet'];
