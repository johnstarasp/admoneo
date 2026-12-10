import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ALL_NOTES } from '@/domain/notes';
import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';
import { makeCategory } from '@test/support/fixtures';

import { FilterSheet } from '../components/FilterSheet';

jest.mock('expo-symbols', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SymbolView: (props: { name: { ios: string } }) => <View testID={`symbol-${props.name.ios}`} /> };
});

const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const categories = [makeCategory({ id: 'w', name: 'Work' }), makeCategory({ id: 'g', name: 'Groceries' })];

type Props = ComponentProps<typeof FilterSheet>;
const baseProps = (over: Partial<Props> = {}): Props => ({
  visible: true,
  categories,
  filter: ALL_NOTES,
  showNoCategory: true,
  onToggleCategory: jest.fn(),
  onToggleNoCategory: jest.fn(),
  onToggleArchived: jest.fn(),
  onClear: jest.fn(),
  onEditCategories: jest.fn(),
  onClose: jest.fn(),
  ...over,
});
const renderSheet = (props: Props) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference="light">
        <FilterSheet {...props} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );

describe('FilterSheet', () => {
  beforeAll(() => initI18n('en'));

  it('lists All notes, each category, No category, Archived and Edit categories', async () => {
    await renderSheet(baseProps());
    expect(screen.getByText(en.notes.filter.title)).toBeTruthy();
    for (const name of [en.notes.filterAll, 'Work', 'Groceries', en.notes.filterNone, en.notes.filterArchived]) {
      expect(screen.getByRole('checkbox', { name })).toBeTruthy();
    }
    expect(screen.getByRole('button', { name: en.notes.editCategories })).toBeTruthy();
  });

  it('sets Edit categories apart with a hairline separator after the filters', async () => {
    await renderSheet(baseProps());
    const separator = screen.getByTestId('filter-sheet-separator');
    expect(separator).toHaveStyle({ height: StyleSheet.hairlineWidth });
    // In reading order: Archived, the separator, then Edit categories.
    const order: string[] = [];
    const walk = (node: unknown): void => {
      if (typeof node === 'string') order.push(node);
      else if (Array.isArray(node)) node.forEach(walk);
      else if (node !== null && typeof node === 'object' && 'props' in node) {
        const { props, children } = node as { props: { testID?: string }; children: unknown };
        if (props.testID) order.push(props.testID);
        walk(children);
      }
    };
    walk(screen.toJSON());
    const at = (needle: string) => order.indexOf(needle);
    expect(at(en.notes.filterArchived)).toBeGreaterThan(-1);
    expect(at(en.notes.filterArchived)).toBeLessThan(at('filter-sheet-separator'));
    expect(at('filter-sheet-separator')).toBeLessThan(at(en.notes.editCategories));
  });

  it('hides No category unless asked', async () => {
    await renderSheet(baseProps({ showNoCategory: false }));
    expect(screen.queryByRole('checkbox', { name: en.notes.filterNone })).toBeNull();
  });

  it('is not shown while closed', async () => {
    await renderSheet(baseProps({ visible: false }));
    expect(screen.queryByTestId('filter-sheet')).toBeNull();
  });

  it('marks All notes when nothing is ticked, and ticked rows when something is', async () => {
    const { unmount } = await renderSheet(baseProps());
    expect(screen.getByRole('checkbox', { name: en.notes.filterAll })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Work' })).not.toBeChecked();
    await unmount();
    await renderSheet(baseProps({ filter: { categoryIds: ['w'], noCategory: true, archived: true } }));
    expect(screen.getByRole('checkbox', { name: 'Work' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: en.notes.filterNone })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: en.notes.filterArchived })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Groceries' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: en.notes.filterAll })).not.toBeChecked();
  });

  it('toggles a row and stays open', async () => {
    const props = baseProps();
    await renderSheet(props);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Work' }));
    expect(props.onToggleCategory).toHaveBeenCalledWith('w');
    await fireEvent.press(screen.getByRole('checkbox', { name: en.notes.filterNone }));
    expect(props.onToggleNoCategory).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('checkbox', { name: en.notes.filterArchived }));
    expect(props.onToggleArchived).toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('clears, closes and edits categories from their rows', async () => {
    const props = baseProps();
    await renderSheet(props);
    await fireEvent.press(screen.getByRole('checkbox', { name: en.notes.filterAll }));
    expect(props.onClear).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: en.actions.done }));
    expect(props.onClose).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: en.notes.editCategories }));
    expect(props.onEditCategories).toHaveBeenCalled();
  });

  describe('size', () => {
    it('is a bottom sheet that fits its rows, never taller than 75% of the screen', async () => {
      await renderSheet(baseProps());
      const sheet = screen.getByTestId('filter-sheet');
      expect(sheet).toHaveStyle({ maxHeight: '75%' });
      expect(StyleSheet.flatten(sheet.props.style).flex).toBeUndefined();
    });

    it('scrolls its rows inside the sheet when they do not fit, under a fixed header with Done', async () => {
      await renderSheet(baseProps());
      expect(screen.getByTestId('filter-sheet-list')).toHaveStyle({ flexGrow: 0, flexShrink: 1 });
      expect(screen.getByRole('button', { name: en.actions.done })).toBeTruthy();
    });

    it("pads the window's own bottom edge, not the tab screen's (the sheet covers the tab bar)", async () => {
      // A tab screen's insets include the tab bar; the sheet sits over it, so it measures its own bottom edge.
      await render(
        <SafeAreaProvider initialMetrics={{ ...metrics, insets: { ...metrics.insets, bottom: 83 } }}>
          <ThemeProvider preference="light">
            <FilterSheet {...baseProps()} />
          </ThemeProvider>
        </SafeAreaProvider>,
      );
      const sheet = screen.getByTestId('filter-sheet-body');
      expect(sheet.props.edges).toMatchObject({ bottom: 'additive', top: 'off' });
      expect(StyleSheet.flatten(sheet.props.style).paddingBottom).toBeUndefined();
    });

    it('closes when the dimmed area above the sheet is tapped', async () => {
      const props = baseProps();
      await renderSheet(props);
      await fireEvent.press(screen.getByTestId('sheet-backdrop', { includeHiddenElements: true }));
      expect(props.onClose).toHaveBeenCalled();
    });
  });
});
