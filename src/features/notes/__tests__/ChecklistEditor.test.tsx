import { fireEvent, render, screen, within } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';
import { Gesture, type PanGesture, GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { ChecklistItem } from '@/domain/notes';
import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';
import { listHolding } from '@test/support/reorderable-list-mock';

import { ChecklistEditor } from '../components/ChecklistEditor';

jest.mock('react-native-reorderable-list', () => jest.requireActual('@test/support/reorderable-list-mock'));
jest.mock('expo-symbols', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SymbolView: (props: { name: { ios: string } }) => <View testID={`symbol-${props.name.ios}`} /> };
});

const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

const open: ChecklistItem[] = [
  { id: 'a', text: 'Milk', done: false },
  { id: 'b', text: 'Eggs', done: false },
  { id: 'c', text: 'Tea', done: false },
];
const done: ChecklistItem[] = [{ id: 'd', text: 'Bread', done: true }];

type Props = ComponentProps<typeof ChecklistEditor>;

const baseProps = (over: Partial<Props> = {}): Props => ({
  openItems: open,
  doneItems: done,
  dragPan: Gesture.Pan() as unknown as PanGesture,
  inputRefFor: () => () => undefined,
  handlers: {
    onToggle: jest.fn(),
    onChangeText: jest.fn(),
    onSubmit: jest.fn(),
    onBackspace: jest.fn(),
    onFocus: jest.fn(),
    onDelete: jest.fn(),
    onMove: jest.fn(),
  },
  editable: true,
  onAddItem: jest.fn(),
  onUntickAll: jest.fn(),
  ...over,
});

const renderEditor = (props: Props) =>
  render(
    <GestureHandlerRootView>
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference="light">
        <ChecklistEditor {...props} />
      </ThemeProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>,
  );

const actionsOf = (text: string) =>
  (screen.getByDisplayValue(text).props.accessibilityActions as { label: string }[]).map((a) => a.label);

describe('ChecklistEditor', () => {
  beforeAll(() => initI18n('en'));

  it('shows the open items first, then the done items struck through', async () => {
    await renderEditor(baseProps());
    expect(screen.getAllByLabelText(en.notes.item).map((input) => input.props.value)).toEqual([
      'Milk',
      'Eggs',
      'Tea',
      'Bread',
    ]);
    expect(StyleSheet.flatten(screen.getByDisplayValue('Bread').props.style)).toMatchObject({
      textDecorationLine: 'line-through',
    });
    expect(StyleSheet.flatten(screen.getByDisplayValue('Milk').props.style).textDecorationLine).toBeUndefined();
  });

  it('only open items have a drag handle', async () => {
    await renderEditor(baseProps());
    expect(screen.getAllByLabelText(en.notes.reorder)).toHaveLength(3);
    expect(within(screen.getByTestId('checklist-item-d')).queryByLabelText(en.notes.reorder)).toBeNull();
    expect(within(screen.getByTestId('checklist-item-a')).getByLabelText(en.notes.reorder)).toBeTruthy();
  });

  it('reorders open items by drag', async () => {
    const props = baseProps();
    await renderEditor(props);
    listHolding('a').onReorder({ from: 0, to: 2 });
    expect(props.handlers.onMove).toHaveBeenCalledWith(0, 2);
  });

  it('shows Untick all only when an item is ticked', async () => {
    const props = baseProps();
    await renderEditor(props);
    await fireEvent.press(screen.getByRole('button', { name: en.notes.untickAll }));
    expect(props.onUntickAll).toHaveBeenCalled();
    await renderEditor(baseProps({ doneItems: [] }));
    expect(screen.queryByRole('button', { name: en.notes.untickAll })).toBeNull();
  });

  it('Add item adds one', async () => {
    const props = baseProps();
    await renderEditor(props);
    await fireEvent.press(screen.getByRole('button', { name: en.notes.addItem }));
    expect(props.onAddItem).toHaveBeenCalled();
  });

  it('lets the Add item label wrap beside its icon, so a long label (Greek, large text) is not cut off', async () => {
    await renderEditor(baseProps());
    const label = within(screen.getByRole('button', { name: en.notes.addItem })).getByText(en.notes.addItem);
    expect(StyleSheet.flatten(label.props.style)).toEqual(expect.objectContaining({ flexShrink: 1 }));
  });

  it('gives open items Move up, Move down and Delete actions (no move past either end), done items Delete', async () => {
    const props = baseProps();
    await renderEditor(props);
    expect(actionsOf('Eggs')).toEqual([en.notes.moveUp, en.notes.moveDown, en.actions.delete]);
    expect(actionsOf('Milk')).toEqual([en.notes.moveDown, en.actions.delete]);
    expect(actionsOf('Tea')).toEqual([en.notes.moveUp, en.actions.delete]);
    expect(actionsOf('Bread')).toEqual([en.actions.delete]);
    const eggs = screen.getByDisplayValue('Eggs');
    await fireEvent(eggs, 'accessibilityAction', { nativeEvent: { actionName: 'moveUp' } });
    expect(props.handlers.onMove).toHaveBeenCalledWith(1, 0);
    await fireEvent(eggs, 'accessibilityAction', { nativeEvent: { actionName: 'moveDown' } });
    expect(props.handlers.onMove).toHaveBeenCalledWith(1, 2);
    await fireEvent(eggs, 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });
    expect(props.handlers.onDelete).toHaveBeenCalledWith('b');
  });

  it('reports ticks, typing, Return, focus and backspace per item', async () => {
    const props = baseProps();
    await renderEditor(props);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Eggs' }));
    expect(props.handlers.onToggle).toHaveBeenCalledWith('b');
    const eggs = screen.getByDisplayValue('Eggs');
    await fireEvent.changeText(eggs, 'Eggs!');
    expect(props.handlers.onChangeText).toHaveBeenCalledWith('b', 'Eggs!');
    await fireEvent(eggs, 'submitEditing');
    expect(props.handlers.onSubmit).toHaveBeenCalledWith('b');
    await fireEvent(eggs, 'focus');
    expect(props.handlers.onFocus).toHaveBeenCalledWith('b');
    await fireEvent(eggs, 'keyPress', { nativeEvent: { key: 'a' } });
    expect(props.handlers.onBackspace).not.toHaveBeenCalled();
    await fireEvent(eggs, 'keyPress', { nativeEvent: { key: 'Backspace' } });
    expect(props.handlers.onBackspace).toHaveBeenCalledWith('b');
  });

  it("labels a blank item's checkbox", async () => {
    await renderEditor(baseProps({ openItems: [{ id: 'x', text: '', done: false }], doneItems: [] }));
    expect(screen.getByRole('checkbox', { name: en.notes.item })).toBeTruthy();
  });

  it('keeps the open items in the note scroll view (the list does not scroll itself), so a focused item is lifted above the keyboard', async () => {
    // The keyboard controller lifts an input only inside the nearest scrollable scroll view around it.
    await renderEditor(baseProps());
    expect((listHolding('a') as { scrollEnabled?: boolean }).scrollEnabled).toBe(false);
  });
});
