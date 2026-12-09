import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { createRef, type ComponentProps } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { SearchBarCommands } from 'react-native-screens';

import type { NotesSort } from '@/domain/notes';
import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';
import { categoryColor } from '@/theme/category-colors';
import { makeCategory, makeNote } from '@test/support/fixtures';

import { NotesScreen } from '../NotesScreen';

jest.mock('expo-router', () => ({ Stack: { Screen: () => null } }));
jest.mock('expo-symbols', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SymbolView: (props: { name: { ios: string } }) => <View testID={`symbol-${props.name.ios}`} /> };
});
type MockListProps = {
  data: unknown[];
  renderItem: (info: { item: unknown; index: number }) => React.ReactElement;
  keyExtractor: (item: unknown) => string;
};
// The drag list needs native gesture refs; in Jest it renders its items as a plain column.
jest.mock('react-native-reorderable-list', () => {
  const { Fragment } = jest.requireActual<typeof import('react')>('react');
  const { ScrollView, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    ScrollViewContainer: ScrollView,
    NestedReorderableList: ({ data, renderItem, keyExtractor }: MockListProps) => (
      <View>
        {data.map((item, index) => (
          <Fragment key={keyExtractor(item)}>{renderItem({ item, index })}</Fragment>
        ))}
      </View>
    ),
    useReorderableDrag: () => () => undefined,
  };
});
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

const baseProps = (over: Partial<Props> = {}): Props => ({
  sort: 'newest',
  canDrag: false,
  pinned: [],
  rest: [report, milk],
  categories,
  filter: { kind: 'all' },
  showNoneFilter: false,
  showTip: false,
  empty: null,
  query: '',
  searchPlaceholder: en.notes.searchPlaceholder,
  searchBarRef: createRef<SearchBarCommands>(),
  onChangeQuery: jest.fn(),
  onSearchButtonPress: jest.fn(),
  onClearSearch: jest.fn(),
  onChangeFilter: jest.fn(),
  onEditCategories: jest.fn(),
  onDismissTip: jest.fn(),
  onOpenNote: jest.fn(),
  onLongPressNote: jest.fn(),
  onMove: jest.fn(),
  onAdd: jest.fn(),
  onSortPress: jest.fn(),
  ...over,
});

const renderScreen = (props: Props) =>
  render(
    <GestureHandlerRootView>
      <SafeAreaProvider initialMetrics={metrics}>
        <ThemeProvider preference="light">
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
    await renderScreen(baseProps({ rest: [], empty: { title: en.notes.emptyTitle, body: en.notes.emptyBody } }));
    expect(screen.getByText(en.notes.emptyTitle)).toBeTruthy();
    expect(screen.getByText(en.notes.emptyBody)).toBeTruthy();
  });

  it('shows drag handles only when dragging is on', async () => {
    await renderScreen(baseProps({ sort: 'manual', canDrag: true }));
    expect(screen.getAllByLabelText(en.notes.reorder)).toHaveLength(2);
    await renderScreen(baseProps({ sort: 'manual', canDrag: false }));
    expect(screen.queryAllByLabelText(en.notes.reorder)).toHaveLength(0);
  });

  it('opens a note on press and reports a long press', async () => {
    const props = baseProps();
    await renderScreen(props);
    await fireEvent.press(screen.getByText('Milk'));
    expect(props.onOpenNote).toHaveBeenCalledWith('g1');
    await fireEvent(screen.getByText('Milk'), 'longPress');
    expect(props.onLongPressNote).toHaveBeenCalledWith(milk);
  });

  it('shows the tip with Got it', async () => {
    const props = baseProps({ showTip: true });
    await renderScreen(props);
    expect(screen.getByText(en.notes.tip)).toBeTruthy();
    await fireEvent.press(screen.getByText(en.notes.gotIt));
    expect(props.onDismissTip).toHaveBeenCalled();
  });

  it('lists the filter chips and reports a choice and Edit categories', async () => {
    const props = baseProps({ showNoneFilter: true });
    await renderScreen(props);
    for (const label of [en.notes.filterAll, 'Work', 'Shop', en.notes.filterNone, en.notes.filterArchived]) {
      expect(screen.getByRole('button', { name: label })).toBeTruthy();
    }
    await fireEvent.press(screen.getByRole('button', { name: 'Work' }));
    expect(props.onChangeFilter).toHaveBeenCalledWith({ kind: 'category', id: 'work' });
    await fireEvent.press(screen.getByRole('button', { name: en.notes.filterArchived }));
    expect(props.onChangeFilter).toHaveBeenCalledWith({ kind: 'archived' });
    await fireEvent.press(screen.getByRole('button', { name: en.notes.editCategories }));
    expect(props.onEditCategories).toHaveBeenCalled();
  });

  it('hides the No category chip unless asked', async () => {
    await renderScreen(baseProps());
    expect(screen.queryByRole('button', { name: en.notes.filterNone })).toBeNull();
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
});
