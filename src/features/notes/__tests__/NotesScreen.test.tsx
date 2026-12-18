import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { createRef, type ComponentProps } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { SearchBarCommands } from 'react-native-screens';

import { ALL_NOTES, type NotesSort } from '@/domain/notes';
import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { getColors, ThemeProvider, type ThemePreference } from '@/theme';
import { categoryColor } from '@/theme/category-colors';
import { makeCategory, makeNote } from '@test/support/fixtures';
import { flatIndexOf, listHolding } from '@test/support/reorderable-list-mock';
import { swipeMethods } from '@test/support/swipeable-mock';

import { NotesScreen } from '../NotesScreen';

let mockScreenOptions: { headerSearchBarOptions?: Record<string, unknown> } | undefined;
jest.mock('expo-router', () => ({
  Stack: {
    Screen: ({ options }: { options: { headerSearchBarOptions?: Record<string, unknown> } }) => {
      mockScreenOptions = options;
      return null;
    },
  },
}));
jest.mock('expo-symbols', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SymbolView: (props: { name: { ios: string } }) => <View testID={`symbol-${props.name.ios}`} /> };
});
// The drag list needs native gesture refs; in Jest it renders its items as a plain column.
jest.mock('react-native-reorderable-list', () => jest.requireActual('@test/support/reorderable-list-mock'));
// The swipe gesture is native: a stand-in renders both action sides and fakes the swipes.
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => jest.requireActual('@test/support/swipeable-mock'));
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));

const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

const work = makeCategory({ id: 'work', name: 'Work', color: 'orange', icon: 'briefcase' });
const groceries = makeCategory({ id: 'groc', name: 'Shop', color: 'green', icon: 'cart' });
const categories = [work, groceries];

const report = makeNote({ id: 'w1', title: 'Quarterly report', categoryId: 'work' });
const milk = makeNote({ id: 'g1', title: 'Milk', categoryId: 'groc' });
const pinnedNote = makeNote({ id: 'p1', title: 'Wifi password', pinned: true, pinnedPosition: 1 });

type Props = ComponentProps<typeof NotesScreen>;
const dragPan = { tag: 'drag-pan' } as unknown as Props['dragPan'];

const baseProps = (over: Partial<Props> = {}): Props => ({
  sort: 'newest',
  canDrag: false,
  dragPan,
  pinned: [],
  rest: [report, milk],
  upcomingNoteIds: new Set<string>(),
  categories,
  filter: ALL_NOTES,
  showNoneFilter: false,
  showTip: false,
  empty: null,
  query: '',
  searchPlaceholder: en.notes.searchPlaceholder,
  searchBarRef: createRef<SearchBarCommands>(),
  onChangeQuery: jest.fn(),
  onSearchButtonPress: jest.fn(),
  onClearSearch: jest.fn(),
  filterLabel: { text: en.notes.filterAll },
  filterSheetOpen: false,
  onOpenFilter: jest.fn(),
  onCloseFilter: jest.fn(),
  onToggleFilterCategory: jest.fn(),
  onToggleFilterNoCategory: jest.fn(),
  onToggleFilterArchived: jest.fn(),
  onClearFilter: jest.fn(),
  onEditCategories: jest.fn(),
  onDismissTip: jest.fn(),
  onOpenNote: jest.fn(),
  onShowNoteActions: jest.fn(),
  noteActionsSheet: {
    visible: false,
    title: '',
    categoryName: '',
    categoryIcon: null,
    categoryColor: null,
    progress: null,
    actions: [],
    onSelect: jest.fn(),
    onClose: jest.fn(),
    onDismiss: jest.fn(),
  },
  noteActions: { onTogglePin: jest.fn(), onMakeReminder: jest.fn(), onToggleArchive: jest.fn(), onDelete: jest.fn(), onSelect: jest.fn() },
  swipeGroup: { willOpen: jest.fn(), closed: jest.fn(), closeOpen: jest.fn() },
  onMove: jest.fn(),
  onMoveStep: jest.fn(),
  onAdd: jest.fn(),
  onSortPress: jest.fn(),
  sortSheetOpen: false,
  onChooseSort: jest.fn(),
  onCloseSort: jest.fn(),
  selection: {
    selecting: false,
    selected: new Set<string>(),
    header: { selecting: false, canSelect: true, title: '', allSelected: false, onSelect: jest.fn(), onCancel: jest.fn(), onToggleAll: jest.fn() },
    actions: [],
    startWith: jest.fn(),
    toggle: jest.fn(),
  },
  ...over,
});

const renderScreen = (props: Props, preference: ThemePreference = 'light') =>
  render(
    <GestureHandlerRootView>
      <SafeAreaProvider initialMetrics={metrics}>
        <ThemeProvider preference={preference}>
          <NotesScreen {...props} />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>,
  );

const SORTS: NotesSort[] = ['manual', 'newest'];

describe('NotesScreen', () => {
  beforeAll(() => initI18n('en'));
  afterEach(() => {
    mockFontScale = 1;
  });

  it.each(SORTS)('(%s) shows the Pinned header only when there are pinned notes', async (sort) => {
    await renderScreen(baseProps({ sort, canDrag: sort === 'manual' }));
    expect(screen.queryByText(en.notes.pinned)).toBeNull();
    expect(screen.getByText('Quarterly report')).toBeTruthy();

    await renderScreen(baseProps({ sort, canDrag: sort === 'manual', pinned: [pinnedNote] }));
    expect(screen.getByText(en.notes.pinned)).toBeTruthy();
    expect(screen.getByText(en.notes.others)).toBeTruthy();
    expect(screen.getByText('Wifi password')).toBeTruthy();
  });

  it.each(SORTS)('(%s) gives each row its category colour bar and icon', async (sort) => {
    await renderScreen(baseProps({ sort }));
    const row = screen.getByTestId('note-row-w1');
    expect(within(row).getByTestId('note-category-bar')).toHaveStyle({
      backgroundColor: categoryColor('orange', 'light'),
    });
    expect(within(row).getByTestId('symbol-briefcase.fill')).toBeTruthy();
    const other = screen.getByTestId('note-row-g1');
    expect(within(other).getByTestId('note-category-bar')).toHaveStyle({
      backgroundColor: categoryColor('green', 'light'),
    });
    expect(within(other).getByTestId('symbol-cart.fill')).toBeTruthy();
  });

  it('shows the empty state when told to', async () => {
    await renderScreen(baseProps({ rest: [], empty: { title: en.notes.emptyTitle, body: en.notes.emptyBody, illustration: 'noNotes' } }));
    expect(screen.getByText(en.notes.emptyTitle)).toBeTruthy();
    expect(screen.getByTestId('empty-illustration', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText(en.notes.emptyBody)).toBeTruthy();
  });

  it('shows drag handles only when dragging is on', async () => {
    await renderScreen(baseProps({ sort: 'manual', canDrag: true }));
    expect(screen.getAllByLabelText(en.notes.reorder)).toHaveLength(2);
    await renderScreen(baseProps({ sort: 'manual', canDrag: false }));
    expect(screen.queryAllByLabelText(en.notes.reorder)).toHaveLength(0);
  });

  it('shows checklist progress and the reminder mark, both in the row label', async () => {
    const items = Array.from({ length: 8 }, (_, i) => ({ id: `i${i}`, text: `item ${i}`, done: i < 3 }));
    const list = makeNote({ id: 'c1', kind: 'checklist', title: 'Trip', items });
    await renderScreen(baseProps({ rest: [list, milk], upcomingNoteIds: new Set(['c1']) }));
    expect(screen.getByText('3/8')).toBeTruthy();
    expect(within(screen.getByTestId('note-row-c1')).getByTestId('symbol-alarm.fill')).toBeTruthy();
    expect(within(screen.getByTestId('note-row-g1')).queryByTestId('symbol-alarm.fill')).toBeNull();
    expect(screen.getByLabelText(/Trip.*3 of 8 done.*reminder set/)).toBeTruthy();
  });

  it('opens a note on press', async () => {
    const props = baseProps();
    await renderScreen(props);
    await fireEvent.press(screen.getByText('Milk'));
    expect(props.onOpenNote).toHaveBeenCalledWith('g1');
  });

  it.each(SORTS)("(%s) a long press on a row asks for that note's actions sheet", async (sort) => {
    const props = baseProps({ sort });
    await renderScreen(props);
    await fireEvent(screen.getByLabelText(/^Milk/), 'longPress');
    expect(props.onShowNoteActions).toHaveBeenCalledWith(milk);
  });

  it('shows the sort sheet when open, with the current sort checked, and hands back the pick', async () => {
    const props = baseProps({ sortSheetOpen: true, sort: 'newest' });
    await renderScreen(props);
    expect(screen.getByRole('button', { name: en.notes.sortNewest })).toBeSelected();
    await fireEvent.press(screen.getByTestId('sort-sheet-manual'));
    expect(props.onChooseSort).toHaveBeenCalledWith('manual');
    await fireEvent.press(screen.getByTestId('sort-sheet-cancel'));
    expect(props.onCloseSort).toHaveBeenCalled();
  });

  it('shows the note actions sheet when open and hands back the pick', async () => {
    const props = baseProps();
    await renderScreen(
      baseProps({
        noteActionsSheet: {
          ...props.noteActionsSheet,
          visible: true,
          title: 'Milk',
          categoryName: 'Shop',
          actions: [{ key: 'pin', label: en.notes.pin, icon: 'pin' }],
        },
      }),
    );
    expect(screen.getByTestId('note-actions-sheet')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('note-actions-sheet-pin'));
    expect(props.noteActionsSheet.onSelect).toHaveBeenCalledWith('pin');
  });

  describe('swipe actions', () => {
    const rowOf = (id: string) => within(screen.getByTestId(`note-row-${id}`));

    it.each(SORTS)('(%s) a swipe right only reveals Pin; a tap on it pins (Unpin on a pinned note)', async (sort) => {
      const props = baseProps({ sort, pinned: [pinnedNote] });
      await renderScreen(props);
      expect(rowOf('g1').getByTestId('swipe-left-actions')).toBeTruthy();
      await fireEvent.press(rowOf('g1').getByTestId('swipe-right'));
      // The swipe itself never pins: it opens the row on its Pin, like Archive / Delete on the other side.
      expect(props.noteActions.onTogglePin).not.toHaveBeenCalled();
      expect(props.swipeGroup.willOpen).toHaveBeenCalledTimes(1);
      swipeMethods.close.mockClear();
      await fireEvent.press(rowOf('g1').getByRole('button', { name: en.notes.pin }));
      expect(props.noteActions.onTogglePin).toHaveBeenCalledWith(milk);
      expect(swipeMethods.close).toHaveBeenCalled();
      await fireEvent.press(rowOf('p1').getByTestId('swipe-right'));
      await fireEvent.press(rowOf('p1').getByRole('button', { name: en.notes.unpin }));
      expect(props.noteActions.onTogglePin).toHaveBeenCalledWith(pinnedNote);
      expect(props.noteActions.onTogglePin).toHaveBeenCalledTimes(2);
    });

    it('no swipe pins, archives or deletes by itself: only a tap on a revealed action does', async () => {
      const props = baseProps();
      await renderScreen(props);
      await fireEvent.press(rowOf('g1').getByTestId('swipe-right'));
      await fireEvent.press(rowOf('g1').getByTestId('swipe-left'));
      expect(props.noteActions.onTogglePin).not.toHaveBeenCalled();
      expect(props.noteActions.onToggleArchive).not.toHaveBeenCalled();
      expect(props.noteActions.onDelete).not.toHaveBeenCalled();
    });

    it.each(SORTS)('(%s) a swipe left reveals Archive and Delete, and keeps only this row open', async (sort) => {
      const props = baseProps({ sort });
      await renderScreen(props);
      await fireEvent.press(rowOf('g1').getByTestId('swipe-left'));
      expect(props.swipeGroup.willOpen).toHaveBeenCalledTimes(1);
      await fireEvent.press(rowOf('g1').getByRole('button', { name: en.notes.archive }));
      expect(props.noteActions.onToggleArchive).toHaveBeenCalledWith(milk);
      await fireEvent.press(rowOf('g1').getByRole('button', { name: en.actions.delete }));
      expect(props.noteActions.onDelete).toHaveBeenCalledWith(milk);
    });

    it('an archived note: no swipe right; a swipe left reveals Unarchive and Delete', async () => {
      const old = makeNote({ id: 'a1', title: 'Old', archived: true });
      const props = baseProps({ rest: [old] });
      await renderScreen(props);
      expect(rowOf('a1').queryByTestId('swipe-left-actions')).toBeNull();
      await fireEvent.press(rowOf('a1').getByTestId('swipe-left'));
      await fireEvent.press(rowOf('a1').getByRole('button', { name: en.notes.swipeUnarchive }));
      expect(props.noteActions.onToggleArchive).toHaveBeenCalledWith(old);
    });

    it('touching another row closes the open one (before a tap or a press-and-hold menu)', async () => {
      const props = baseProps();
      await renderScreen(props);
      await fireEvent(screen.getByText('Milk'), 'pressIn');
      expect(props.swipeGroup.closeOpen).toHaveBeenCalled();
    });

    it('hides the swipe actions from VoiceOver / TalkBack until their side is open', async () => {
      await renderScreen(baseProps());
      expect(screen.queryByRole('button', { name: en.notes.archive })).toBeNull();
      expect(screen.queryByRole('button', { name: en.notes.pin })).toBeNull();
      await fireEvent.press(rowOf('g1').getByTestId('swipe-left'));
      expect(screen.getByRole('button', { name: en.notes.archive })).toBeTruthy();
      expect(screen.queryByRole('button', { name: en.notes.pin })).toBeNull();
      await fireEvent.press(rowOf('g1').getByTestId('swipe-right'));
      expect(screen.getByRole('button', { name: en.notes.pin })).toBeTruthy();
      expect(screen.queryByRole('button', { name: en.notes.archive })).toBeNull();
    });

    it('with large text, the actions show only their icons and keep their labels for assistive tech', async () => {
      mockFontScale = 2;
      await renderScreen(baseProps());
      await fireEvent.press(rowOf('g1').getByTestId('swipe-left'));
      expect(rowOf('g1').queryByText(en.notes.archive)).toBeNull();
      expect(rowOf('g1').getByRole('button', { name: en.notes.archive })).toBeTruthy();
      expect(rowOf('g1').queryByText(en.notes.pin)).toBeNull();
    });

    it('in My order, a swipe never starts on the drag handle', async () => {
      await renderScreen(baseProps({ sort: 'manual', canDrag: true }));
      expect(JSON.parse(rowOf('g1').getByTestId('swipeable').props.accessibilityHint)).toEqual({ right: -64 });
      await renderScreen(baseProps({ sort: 'newest' }));
      expect(JSON.parse(rowOf('g1').getByTestId('swipeable').props.accessibilityHint)).toBeNull();
    });
  });

  it('shows the tip with Got it', async () => {
    const props = baseProps({ showTip: true });
    await renderScreen(props);
    expect(screen.getByText(en.notes.tip)).toBeTruthy();
    await fireEvent.press(screen.getByText(en.notes.gotIt));
    expect(props.onDismissTip).toHaveBeenCalled();
  });

  it('shows one filter button that opens the sheet, and no chips', async () => {
    const props = baseProps({ filterLabel: { text: 'Work', icon: 'archive' } });
    await renderScreen(props);
    expect(screen.queryByTestId('filter-sheet')).toBeNull();
    expect(screen.queryByRole('button', { name: en.notes.filterArchived })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Filter: Work' }));
    expect(props.onOpenFilter).toHaveBeenCalled();
  });

  it('shows the filter sheet when open and wires its rows', async () => {
    const props = baseProps({ filterSheetOpen: true, showNoneFilter: true });
    await renderScreen(props);
    expect(screen.getByTestId('filter-sheet')).toBeTruthy();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Work' }));
    expect(props.onToggleFilterCategory).toHaveBeenCalledWith('work');
    await fireEvent.press(screen.getByRole('checkbox', { name: en.notes.filterNone }));
    expect(props.onToggleFilterNoCategory).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('checkbox', { name: en.notes.filterArchived }));
    expect(props.onToggleFilterArchived).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: en.notes.editCategories }));
    expect(props.onEditCategories).toHaveBeenCalled();
  });

  it('wraps titles to 2 lines, or 3 with large text', async () => {
    await renderScreen(baseProps());
    expect(screen.getByText('Milk').props.numberOfLines).toBe(2);
    mockFontScale = 2;
    await renderScreen(baseProps());
    expect(screen.getByText('Milk').props.numberOfLines).toBe(3);
  });

  it('shows the add button with its own label', async () => {
    const props = baseProps();
    await renderScreen(props);
    await fireEvent.press(screen.getByRole('button', { name: en.notes.addNote }));
    expect(props.onAdd).toHaveBeenCalled();
  });

  it('in My order, draws Pinned and the rest in one list with the handle-only drag pan from the container', async () => {
    await renderScreen(baseProps({ sort: 'manual', canDrag: true, pinned: [pinnedNote] }));
    expect(listHolding('p1')).toBe(listHolding('g1'));
    expect(listHolding('g1').panGesture).toBe(dragPan);
    expect(listHolding('g1').dragEnabled).toBe(true);
  });

  it('in My order, turns dragging off with the handles', async () => {
    await renderScreen(baseProps({ sort: 'manual', canDrag: false }));
    expect(listHolding('g1').dragEnabled).toBe(false);
  });

  it('in My order, keeps the page under the header while a row is lifted (insets do not follow scrollEnabled)', async () => {
    // The drag turns the page's scrolling off; with "automatic" insets iOS then drops the header's top inset and
    // the list jumps up under the search header, leaving the lifted row a thin strip.
    await renderScreen(baseProps({ sort: 'manual', canDrag: true }));
    expect(screen.getByTestId('notes-list').props.contentInsetAdjustmentBehavior).toBe('always');
  });

  it('iOS dark: the native search bar sits on a solid theme field, so its placeholder and magnifier stay readable', async () => {
    await renderScreen(baseProps(), 'dark');
    const dark = getColors('dark', { platform: 'ios', highContrast: false });
    expect(mockScreenOptions?.headerSearchBarOptions).toMatchObject({
      barTintColor: dark.searchField,
      textColor: dark.text,
      tintColor: dark.tint,
    });
  });

  it('Android dark: the search field uses the bright search placeholder on the search field colour', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    try {
      await renderScreen(baseProps(), 'dark');
      const dark = getColors('dark', { platform: 'android', highContrast: false });
      const search = screen.getByLabelText(en.notes.searchPlaceholder);
      expect(search.props.placeholderTextColor).toBe(dark.searchPlaceholder);
      expect(search).toHaveStyle({ backgroundColor: dark.searchField });
    } finally {
      jest.restoreAllMocks();
    }
  });

  it('reports a drop in My order with its section and indexes', async () => {
    const props = baseProps({ sort: 'manual', canDrag: true, pinned: [pinnedNote] });
    await renderScreen(props);
    // One flat list: Pinned header, Wifi password, Notes header, Quarterly report, Milk.
    expect(flatIndexOf('g1')).toBe(4);
    await act(async () => listHolding('g1').onReorder({ from: 4, to: 3 }));
    expect(props.onMove).toHaveBeenCalledWith('rest', 1, 0);
    // Dropped above its section: it lands first in its own section, never among the pinned notes.
    await act(async () => listHolding('g1').onReorder({ from: 4, to: 1 }));
    expect(props.onMove).toHaveBeenLastCalledWith('rest', 1, 0);
    expect(props.onMove).toHaveBeenCalledTimes(2);
    // Dropped back on its own place: nothing moves.
    await act(async () => listHolding('p1').onReorder({ from: 1, to: 4 }));
    expect(props.onMove).toHaveBeenCalledTimes(2);
  });

  describe('accessibility actions', () => {
    const actionsOf = (label: string) =>
      (screen.getByLabelText(label).props.accessibilityActions as { name: string; label: string }[]).map((a) => a.label);
    const act11y = (label: string, actionName: string) =>
      fireEvent(screen.getByLabelText(label), 'accessibilityAction', { nativeEvent: { actionName } });

    it('offers the note actions, and Move up / down within the section while dragging is on', async () => {
      const props = baseProps({ sort: 'manual', canDrag: true });
      await renderScreen(props);
      const live = [en.selection.select, en.notes.pin, en.notes.makeReminder, en.notes.archive, en.actions.delete];
      expect(actionsOf('Quarterly report, Work')).toEqual([...live, en.notes.moveDown]);
      expect(actionsOf('Milk, Shop')).toEqual([...live, en.notes.moveUp]);
      await act11y('Milk, Shop', 'moveUp');
      expect(props.onMoveStep).toHaveBeenCalledWith('rest', 'g1', -1);
      await act11y('Quarterly report, Work', 'moveDown');
      expect(props.onMoveStep).toHaveBeenCalledWith('rest', 'w1', 1);
      await act11y('Milk, Shop', 'pin');
      expect(props.noteActions.onTogglePin).toHaveBeenCalledWith(milk);
      await act11y('Milk, Shop', 'makeReminder');
      expect(props.noteActions.onMakeReminder).toHaveBeenCalledWith(milk);
      await act11y('Milk, Shop', 'archive');
      expect(props.noteActions.onToggleArchive).toHaveBeenCalledWith(milk);
      await act11y('Milk, Shop', 'delete');
      expect(props.noteActions.onDelete).toHaveBeenCalledWith(milk);
    });

    it('offers no moves when dragging is off', async () => {
      const live = [en.selection.select, en.notes.pin, en.notes.makeReminder, en.notes.archive, en.actions.delete];
      await renderScreen(baseProps({ sort: 'manual', canDrag: false }));
      expect(actionsOf('Milk, Shop')).toEqual(live);
      await renderScreen(baseProps({ sort: 'newest' }));
      expect(actionsOf('Milk, Shop')).toEqual(live);
    });

    it('a pinned note offers Unpin; an archived note only Unarchive and Delete', async () => {
      const old = makeNote({ id: 'a1', title: 'Old', archived: true });
      await renderScreen(baseProps({ sort: 'manual', canDrag: true, pinned: [pinnedNote], rest: [old] }));
      expect(actionsOf(`Wifi password, ${en.notes.pinnedNote}`)).toEqual([
        en.selection.select,
        en.notes.unpin,
        en.notes.makeReminder,
        en.notes.archive,
        en.actions.delete,
      ]);
      expect(actionsOf('Old')).toEqual([en.selection.select, en.notes.unarchive, en.actions.delete]);
    });
  });
});
