import { useCallback, useMemo, useRef } from 'react';
import type { SearchBarCommands } from 'react-native-screens';

import { useT } from '@/i18n';
import { useTextScale } from '@/theme/useTextScale';

import { emptyTexts } from './empty-texts';
import { showSortSheet } from './note-actions';
import { openCategories } from './notes-navigation';
import { NotesScreen } from './NotesScreen';
import { useHandleDragPan } from './use-handle-drag-pan';
import { useNotesViewModel } from './use-notes-view-model';

/** The Notes tab's behaviour: the view model, the sort sheet, search blur and the empty-state texts. */
export const NotesScreenContainer = () => {
  const vm = useNotesViewModel();
  const t = useT();
  const { sort, setSort, setQuery } = vm;
  // The native iOS search bar owns its keyboard: blur it through its ref on Search.
  const searchBarRef = useRef<SearchBarCommands | null>(null);
  const onSearchButtonPress = useCallback(() => searchBarRef.current?.blur(), []);
  const onClearSearch = useCallback(() => setQuery(''), [setQuery]);
  const onSortPress = useCallback(() => showSortSheet(sort, t, setSort), [sort, t, setSort]);
  const pinnedPan = useHandleDragPan();
  const restPan = useHandleDragPan();
  const dragPans = useMemo(() => ({ pinned: pinnedPan, rest: restPan }), [pinnedPan, restPan]);
  const { isEnlarged } = useTextScale();
  const searchPlaceholder = t(isEnlarged ? 'notes.searchPlaceholderShort' : 'notes.searchPlaceholder');
  const empty = vm.isEmpty ? emptyTexts(vm.hasNotes, vm.filter, vm.query.trim() !== '', t) : null;

  return (
    <NotesScreen
      sort={sort}
      canDrag={vm.canDrag}
      dragPans={dragPans}
      pinned={vm.pinned}
      rest={vm.rest}
      categories={vm.categories}
      upcomingNoteIds={vm.upcomingNoteIds}
      filter={vm.filter}
      showNoneFilter={vm.showNoneFilter}
      showTip={vm.showTip}
      empty={empty}
      query={vm.query}
      searchPlaceholder={searchPlaceholder}
      searchBarRef={searchBarRef}
      onChangeQuery={setQuery}
      onSearchButtonPress={onSearchButtonPress}
      onClearSearch={onClearSearch}
      onChangeFilter={vm.setFilter}
      onEditCategories={openCategories}
      onDismissTip={vm.dismissTip}
      onOpenNote={vm.openNote}
      onLongPressNote={vm.onLongPress}
      onMove={vm.onMove}
      onMoveStep={vm.onMoveStep}
      onAdd={vm.addNote}
      onSortPress={onSortPress}
    />
  );
};
