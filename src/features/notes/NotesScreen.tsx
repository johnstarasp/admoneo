import { Stack } from 'expo-router';
import type { RefObject } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import type { AnimatedStyle } from 'react-native-reanimated';
import type { PanGesture } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SearchBarCommands } from 'react-native-screens';

import type { IllustrationKind } from '@/components/illustrations/types';
import { listBottomPadding } from '@/components/list-bottom-padding';
import type { Note, NoteCategory, NotesFilter, NotesSort } from '@/domain/notes';
import { AddButtonContainer } from '@/features/home/components/AddButtonContainer';
import { ADD_BUTTON_SIZE } from '@/features/home/components/constants';
import { selectionBarBottom, selectionListPadding } from '@/features/shared/selection/bar-bottom';
import { HeaderTextButton } from '@/features/shared/selection/HeaderTextButton';
import { SelectButton } from '@/features/shared/selection/SelectButton';
import { SelectionBar } from '@/features/shared/selection/SelectionBar';
import { UndoBarContainer } from '@/features/shared/selection/UndoBarContainer';
import { useT } from '@/i18n';
import type { NoteSection } from '@/services/note-service';
import { searchBarColors, space, useTheme } from '@/theme';

import { ManualNotesList } from './components/ManualNotesList';
import { FilterSheet } from './components/FilterSheet';
import { NoteActionsSheet } from './components/NoteActionsSheet';
import { NotesEmptyState } from './components/NotesEmptyState';
import { NotesListHeader } from './components/NotesListHeader';
import { SortedNotesList } from './components/SortedNotesList';
import { SortMenuButton } from './components/SortMenuButton';
import { SortSheet } from './components/SortSheet';
import { FAB_CLEARANCE } from './constants';
import type { NoteActionHandlers } from './note-menu';
import type { NoteActionsSheetState } from './use-note-actions-sheet';
import type { NotesSelection } from './use-notes-selection';
import type { SwipeGroup } from './use-swipe-group';
import type { FilterLabel } from './filter-label';
import { styles } from './NotesScreen.styles';

type NotesScreenProps = {
  sort: NotesSort;
  canDrag: boolean;
  /** My order's drag pan (limited to the handles). */
  dragPan: PanGesture;
  pinned: Note[];
  rest: Note[];
  categories: NoteCategory[];
  /** Ids of notes with an upcoming reminder. */
  upcomingNoteIds: ReadonlySet<string>;
  filter: NotesFilter;
  showNoneFilter: boolean;
  filterLabel: FilterLabel;
  filterSheetOpen: boolean;
  showTip: boolean;
  /** The empty state's illustration float (still while the screen is not focused). */
  emptyIllustrationStyle?: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
  /** The empty state's texts, or null while there are notes to show. */
  empty: { title: string; body: string | null; illustration: IllustrationKind } | null;
  query: string;
  searchPlaceholder: string;
  searchBarRef: RefObject<SearchBarCommands | null>;
  onChangeQuery: (query: string) => void;
  onSearchButtonPress: () => void;
  onClearSearch: () => void;
  onOpenFilter: () => void;
  onCloseFilter: () => void;
  onToggleFilterCategory: (id: string) => void;
  onToggleFilterNoCategory: () => void;
  onToggleFilterArchived: () => void;
  onClearFilter: () => void;
  onEditCategories: () => void;
  onDismissTip: () => void;
  onOpenNote: (id: string) => void;
  /** A long press on a row: opens the actions sheet for that note. */
  onShowNoteActions: (note: Note) => void;
  /** The one note actions sheet (its props). */
  noteActionsSheet: NoteActionsSheetState;
  /** A row's swipe, sheet and accessibility actions. */
  noteActions: NoteActionHandlers;
  /** Keeps one row swiped open at a time. */
  swipeGroup: SwipeGroup;
  onMove: (section: NoteSection, fromIndex: number, toIndex: number) => void;
  onMoveStep: (section: NoteSection, id: string, step: -1 | 1) => void;
  onAdd: () => void;
  /** The header's sort button: opens the sort sheet. */
  onSortPress: () => void;
  sortSheetOpen: boolean;
  onChooseSort: (sort: NotesSort) => void;
  onCloseSort: () => void;
  selection: NotesSelection;
};

/**
 * The Notes tab: tip, search, the sort sheet, the filter button and sheet, Pinned then the rest (draggable in My order), a note's
 * long-press actions sheet, and the + button.
 */
export const NotesScreen = ({
  sort,
  canDrag,
  dragPan,
  pinned,
  rest,
  categories,
  upcomingNoteIds,
  filter,
  showNoneFilter,
  filterLabel,
  filterSheetOpen,
  showTip,
  empty,
  emptyIllustrationStyle,
  query,
  searchPlaceholder,
  searchBarRef,
  onChangeQuery,
  onSearchButtonPress,
  onClearSearch,
  onOpenFilter,
  onCloseFilter,
  onToggleFilterCategory,
  onToggleFilterNoCategory,
  onToggleFilterArchived,
  onClearFilter,
  onEditCategories,
  onDismissTip,
  onOpenNote,
  onShowNoteActions,
  noteActionsSheet,
  noteActions,
  swipeGroup,
  onMove,
  onMoveStep,
  onAdd,
  onSortPress,
  sortSheetOpen,
  onChooseSort,
  onCloseSort,
  selection,
}: NotesScreenProps) => {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const isIos = Platform.OS === 'ios';

  const header = (
    <NotesListHeader
      showTip={showTip && !selection.selecting}
      onDismissTip={onDismissTip}
      query={query}
      searchPlaceholder={searchPlaceholder}
      onChangeQuery={onChangeQuery}
      filterLabel={filterLabel}
      onOpenFilter={onOpenFilter}
    />
  );
  const emptyState = empty ? (
    <NotesEmptyState
      title={empty.title}
      body={empty.body}
      illustration={empty.illustration}
      illustrationStyle={emptyIllustrationStyle}
    />
  ) : null;
  const contentContainerStyle = {
    paddingTop: space.md,
    paddingBottom: listBottomPadding(Platform.OS, insets.bottom) + FAB_CLEARANCE + selectionListPadding(selection.selecting),
    paddingHorizontal: space.lg,
  };
  const rows = {
    pinned,
    rest,
    categories,
    upcomingNoteIds,
    header,
    empty: emptyState,
    contentContainerStyle,
    onOpenNote,
    onShowNoteActions,
    noteActions,
    swipeGroup,
    selecting: selection.selecting,
    selected: selection.selected,
    onToggleSelect: selection.toggle,
  };
  const sel = selection.header;
  const headerOptions = sel.selecting
    ? {
        title: sel.title,
        headerLeft: () => <HeaderTextButton label={t('actions.cancel')} onPress={sel.onCancel} />,
        headerRight: () => (
          <HeaderTextButton
            label={t(sel.allSelected ? 'selection.deselectAll' : 'selection.selectAll')}
            onPress={sel.onToggleAll}
          />
        ),
      }
    : {
        // Set back explicitly: the screen keeps the last title it was given.
        title: t('screens.notes'),
        headerLeft: () => null,
        headerRight: () => (
          <View style={styles.headerButtons}>
            {sel.canSelect ? <SelectButton onPress={sel.onSelect} /> : null}
            <SortMenuButton onPress={onSortPress} />
          </View>
        ),
      };
  const barBottom = selectionBarBottom(insets.bottom);

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          ...headerOptions,
          // iOS searches in the native header bar; Android has a field above the filter button.
          headerSearchBarOptions: isIos
            ? {
                ref: searchBarRef,
                placeholder: searchPlaceholder,
                ...searchBarColors(colors),
                autoCapitalize: 'none',
                onChangeText: (e) => onChangeQuery(e.nativeEvent.text),
                onSearchButtonPress,
                onCancelButtonPress: onClearSearch,
              }
            : undefined,
        }}
      />
      {sort === 'manual' ? <ManualNotesList {...rows} canDrag={canDrag && !selection.selecting} dragPan={dragPan} onMove={onMove} onMoveStep={onMoveStep} /> : <SortedNotesList {...rows} />}
      <FilterSheet
        visible={filterSheetOpen}
        categories={categories}
        filter={filter}
        showNoCategory={showNoneFilter}
        onToggleCategory={onToggleFilterCategory}
        onToggleNoCategory={onToggleFilterNoCategory}
        onToggleArchived={onToggleFilterArchived}
        onClear={onClearFilter}
        onEditCategories={onEditCategories}
        onClose={onCloseFilter}
      />
      <SortSheet visible={sortSheetOpen} sort={sort} onSelect={onChooseSort} onClose={onCloseSort} />
      <NoteActionsSheet {...noteActionsSheet} />
      {selection.selecting ? (
        <SelectionBar actions={selection.actions} bottom={barBottom} />
      ) : (
        <>
          <AddButtonContainer
            onPress={onAdd}
            accessibilityLabel={t('notes.addNote')}
            style={[styles.fab, { bottom: insets.bottom + space.lg }]}
          />
          {/* Above the Add button. */}
          <UndoBarContainer bottom={insets.bottom + space.lg + ADD_BUTTON_SIZE + space.md} />
        </>
      )}
    </View>
  );
};
