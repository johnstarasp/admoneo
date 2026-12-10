import { fireEvent, render, screen } from '@testing-library/react-native';
import { createRef, type ComponentProps, type ComponentRef } from 'react';
import { StyleSheet, type TextInput } from 'react-native';
import * as RN from 'react-native';
import { Gesture, GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';

import { ChecklistItemRow } from '../components/ChecklistItemRow';

jest.mock('expo-symbols', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SymbolView: (props: { name: { ios: string } }) => <View testID={`symbol-${props.name.ios}`} /> };
});

const metrics = { frame: { x: 0, y: 0, width: 320, height: 568 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

type Props = ComponentProps<typeof ChecklistItemRow>;

const baseProps = (over: Partial<Props> = {}): Props => ({
  text: 'Milk',
  done: false,
  editable: true,
  inputRef: createRef<ComponentRef<typeof TextInput>>(),
  checkboxLabel: 'Milk',
  accessibilityActions: [],
  onAccessibilityAction: jest.fn(),
  onToggle: jest.fn(),
  onChangeText: jest.fn(),
  onSubmit: jest.fn(),
  onKeyPress: jest.fn(),
  onFocus: jest.fn(),
  ...over,
});

const renderRow = (props: Props) =>
  render(
    <GestureHandlerRootView>
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference="light">
        <ChecklistItemRow {...props} />
      </ThemeProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>,
  );

describe('ChecklistItemRow', () => {
  beforeAll(() => initI18n('en'));
  afterEach(() => jest.restoreAllMocks());

  it('has a checkbox with its checked state that reports a tap', async () => {
    const props = baseProps();
    await renderRow(props);
    const box = screen.getByRole('checkbox', { name: 'Milk' });
    expect(box.props.accessibilityState).toMatchObject({ checked: false });
    await fireEvent.press(box);
    expect(props.onToggle).toHaveBeenCalled();
    await renderRow(baseProps({ done: true }));
    expect(screen.getByRole('checkbox', { name: 'Milk' }).props.accessibilityState).toMatchObject({ checked: true });
  });

  it('Return submits instead of adding a line; keys, typing and focus are reported; text is capped at 500', async () => {
    const props = baseProps();
    await renderRow(props);
    const input = screen.getByDisplayValue('Milk');
    expect(input.props.multiline).toBe(true);
    expect(input.props.submitBehavior).toBe('submit');
    expect(input.props.maxLength).toBe(500);
    await fireEvent(input, 'submitEditing');
    expect(props.onSubmit).toHaveBeenCalled();
    await fireEvent(input, 'keyPress', { nativeEvent: { key: 'Backspace' } });
    expect(props.onKeyPress).toHaveBeenCalledWith('Backspace');
    await fireEvent.changeText(input, 'Milks');
    expect(props.onChangeText).toHaveBeenCalledWith('Milks');
    await fireEvent(input, 'focus');
    expect(props.onFocus).toHaveBeenCalled();
  });

  it('is read-only while a convert runs', async () => {
    await renderRow(baseProps({ editable: false }));
    expect(screen.getByDisplayValue('Milk').props.editable).toBe(false);
  });

  it('strikes a done item through', async () => {
    await renderRow(baseProps({ done: true }));
    expect(StyleSheet.flatten(screen.getByDisplayValue('Milk').props.style)).toMatchObject({
      textDecorationLine: 'line-through',
    });
    await renderRow(baseProps({ done: false }));
    expect(StyleSheet.flatten(screen.getByDisplayValue('Milk').props.style).textDecorationLine).toBeUndefined();
  });

  it('shows the drag handle only when the row can be dragged', async () => {
    await renderRow(baseProps());
    expect(screen.queryByLabelText(en.notes.reorder)).toBeNull();
    await renderRow(baseProps({ dragHold: Gesture.LongPress() }));
    expect(screen.getByLabelText(en.notes.reorder)).toBeTruthy();
  });

  it('wraps long text at large text sizes instead of cutting it to one line', async () => {
    jest.spyOn(RN, 'useWindowDimensions').mockReturnValue({ width: 320, height: 568, scale: 2, fontScale: 2 });
    const long = 'A very long checklist item that wraps onto several lines at the largest text size';
    await renderRow(baseProps({ text: long, dragHold: Gesture.LongPress() }));
    const input = screen.getByDisplayValue(long);
    expect(input.props.multiline).toBe(true);
    expect(input.props.numberOfLines).toBeUndefined();
    expect(input.props.scrollEnabled).toBe(false);
    expect(screen.getByRole('checkbox')).toBeTruthy();
    expect(screen.getByLabelText(en.notes.reorder)).toBeTruthy();
  });

  it('a done item is struck through plainly', async () => {
    await renderRow(baseProps({ done: true }));
    const input = screen.getByDisplayValue('Milk');
    expect(StyleSheet.flatten(input.props.style).textDecorationLine).toBe('line-through');
    expect(screen.queryByTestId('checklist-strike-sweep', { includeHiddenElements: true })).toBeNull();
  });

  it('a just-ticked item sweeps its strike-through in instead', async () => {
    await renderRow(baseProps({ done: true, sweeping: true }));
    const input = screen.getByDisplayValue('Milk');
    expect(StyleSheet.flatten(input.props.style).textDecorationLine).toBeUndefined();
    const sweep = screen.getByTestId('checklist-strike-sweep', { includeHiddenElements: true });
    expect(sweep.props.pointerEvents).toBe('none');
  });
});
