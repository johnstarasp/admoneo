import { useIsFocused } from 'expo-router';
import { useCallback, useMemo, useRef } from 'react';
import type { SearchBarCommands } from 'react-native-screens';

import { useIdleFloat } from '@/components/delight/use-idle-float';
import { displayTitle } from '@/domain/notes';
import { haptics } from '@/features/shared/haptics';
import { useT } from '@/i18n';
import { useTextScale } from '@/theme/useTextScale';

import { emptyTexts } from './empty-texts';
import { filterLabel } from './filter-label';
import { confirmDeleteNote } from './note-actions';
import { openCategories } from './notes-navigation';
import type { NoteActionHandlers } from './note-menu';
import { NotesScreen } from './NotesScreen';
import { useHandleDragPan } from './use-handle-drag-pan';
import { useNoteActionsSheet } from './use-note-actions-sheet';
import { useNotesSelection } from './use-notes-selection';
import { useNotesViewModel } from './use-notes-view-model';
import { useSwipeGroup } from './use-swipe-group';

/**
 * The Notes tab's behaviour: the view model, haptics and the delete confirm around the note actions, the note actions
 * sheet, the sort sheet,
 * search blur and the empty-state texts.
 */
export const NotesScreenContainer = () => {
  const vm = useNotesViewModel();
  const t = useT();
  const { setQuery } = vm;
  // The native iOS search bar owns its keyboard: blur it through its ref on Search.
  const searchBarRef = useRef<SearchBarCommands | null>(null);
  const onSearchButtonPress = useCallback(() => searchBarRef.current?.blur(), []);
  const onClearSearch = useCallback(() => setQuery(''), [setQuery]);
  const dragPan = useHandleDragPan();
  const { isEnlarged } = useTextScale();
  const searchPlaceholder = t(isEnlarged ? 'notes.searchPlaceholderShort' : 'notes.searchPlaceholder');
  const { categories, filter, closeFilterSheet } = vm;
  const label = useMemo(() => filterLabel(filter, categories, t), [filter, categories, t]);
  // The sheet closes first, so the categories screen opens on the Notes tab and not under a sheet.
  const onEditCategories = useCallback(() => {
    closeFilterSheet();
    openCategories();
  }, [closeFilterSheet]);
  const swipeGroup = useSwipeGroup();
  // Same feedback as Home's rows: a success tap for a pin (like Done), a light one for the rest (a delete's only once
  // it is confirmed, never on Cancel).
  const { noteActions: actions } = vm;
  const shown = useMemo(() => [...vm.pinned, ...vm.rest], [vm.pinned, vm.rest]);
  const selection = useNotesSelection(shown);
  const { startWith } = selection;
  const noteActions = useMemo<NoteActionHandlers>(
    () => ({
      onTogglePin: (note) => {
        haptics.success();
        actions.onTogglePin(note);
      },
      onMakeReminder: actions.onMakeReminder,
      onToggleArchive: (note) => {
        haptics.light();
        actions.onToggleArchive(note);
      },
      onDelete: (note) =>
        confirmDeleteNote(displayTitle(note) || t('notes.untitled'), t, () => {
          haptics.light();
          actions.onDelete(note);
        }),
      onSelect: startWith,
    }),
    [actions, t, startWith],
  );
  // One actions sheet for the whole list: a long press on a row opens it for that note.
  const noteSheet = useNoteActionsSheet(vm.categories, noteActions);
  const empty = vm.isEmpty ? emptyTexts(vm.hasNotes, vm.filter, vm.query.trim() !== '', t) : null;
  // The empty state's illustration floats only while Notes is the screen in front.
  const isFocused = useIsFocused();
  const emptyIllustrationStyle = useIdleFloat(isFocused && empty !== null);

  return (
    <NotesScreen
      sort={vm.sort}
      canDrag={vm.canDrag}
      dragPan={dragPan}
      pinned={vm.pinned}
      rest={vm.rest}
      categories={vm.categories}
      upcomingNoteIds={vm.upcomingNoteIds}
      filter={vm.filter}
      showNoneFilter={vm.showNoneFilter}
      filterLabel={label}
      filterSheetOpen={vm.filterSheetOpen}
      showTip={vm.showTip}
      empty={empty}
      emptyIllustrationStyle={emptyIllustrationStyle}
      query={vm.query}
      searchPlaceholder={searchPlaceholder}
      searchBarRef={searchBarRef}
      onChangeQuery={setQuery}
      onSearchButtonPress={onSearchButtonPress}
      onClearSearch={onClearSearch}
      onOpenFilter={vm.openFilterSheet}
      onCloseFilter={closeFilterSheet}
      onToggleFilterCategory={vm.toggleFilterCategory}
      onToggleFilterNoCategory={vm.toggleFilterNoCategory}
      onToggleFilterArchived={vm.toggleFilterArchived}
      onClearFilter={vm.clearFilter}
      onEditCategories={onEditCategories}
      onDismissTip={vm.dismissTip}
      onOpenNote={vm.openNote}
      onShowNoteActions={noteSheet.open}
      noteActionsSheet={noteSheet.sheet}
      noteActions={noteActions}
      swipeGroup={swipeGroup}
      onMove={vm.onMove}
      onMoveStep={vm.onMoveStep}
      onAdd={vm.addNote}
      onSortPress={vm.openSortSheet}
      sortSheetOpen={vm.sortSheetOpen}
      onChooseSort={vm.chooseSort}
      onCloseSort={vm.closeSortSheet}
      selection={selection}
    />
  );
};
