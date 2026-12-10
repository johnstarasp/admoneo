import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { getColors, ThemeProvider } from '@/theme';

import { ActionSheet } from '../ActionSheet';

jest.mock('expo-symbols', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    SymbolView: (props: { name: { ios: string }; tintColor: string }) => (
      <View testID={`symbol-${props.name.ios}`} style={{ borderColor: props.tintColor }} />
    ),
  };
});

const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const light = getColors('light', { platform: 'ios', highContrast: false });

type Props = ComponentProps<typeof ActionSheet>;
const baseProps = (over: Partial<Props> = {}): Props => ({
  visible: true,
  testID: 'demo-sheet',
  title: 'Grocery list',
  actions: [
    { key: 'pin', label: 'Pin', icon: 'pin' },
    { key: 'sorted', label: 'Newest first', checked: true },
    { key: 'delete', label: 'Delete', icon: 'trash', destructive: true },
  ],
  cancelLabel: 'Cancel',
  onSelect: jest.fn(),
  onClose: jest.fn(),
  ...over,
});
const renderSheet = (props: Props) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference="light">
        <ActionSheet {...props} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
const textColor = (label: string) => StyleSheet.flatten(screen.getByText(label).props.style).color;

describe('ActionSheet', () => {
  it('shows the title, a subtitle, a divider, a row per action with its icon, and Cancel', async () => {
    await renderSheet(baseProps({ subtitle: <Text>Groceries · 3/7</Text>, titleLines: 2 }));
    expect(screen.getByText('Grocery list').props.numberOfLines).toBe(2);
    expect(screen.getByText('Groceries · 3/7')).toBeTruthy();
    expect(screen.getByTestId('sheet-divider', { includeHiddenElements: true })).toBeTruthy();
    for (const name of ['Pin', 'Newest first', 'Delete', 'Cancel']) expect(screen.getByRole('button', { name })).toBeTruthy();
    expect(screen.getByTestId('demo-sheet-pin')).toBeTruthy();
    expect(screen.getByTestId('demo-sheet-cancel')).toBeTruthy();
    expect(screen.getByTestId('symbol-pin', { includeHiddenElements: true })).toBeTruthy();
  });

  it('draws a destructive action in the alarm colour, the rest in the text colour', async () => {
    await renderSheet(baseProps());
    expect(textColor('Delete')).toBe(light.alarm);
    expect(textColor('Pin')).toBe(light.text);
  });

  it('marks the checked action with a tint check, and says it is selected', async () => {
    await renderSheet(baseProps());
    expect(screen.getByRole('button', { name: 'Newest first' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Pin' })).not.toBeSelected();
    expect(screen.getAllByTestId('symbol-checkmark', { includeHiddenElements: true })).toHaveLength(1);
  });

  it('a row hands back its key; Cancel closes', async () => {
    const props = baseProps();
    await renderSheet(props);
    await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
    expect(props.onSelect).toHaveBeenCalledWith('delete');
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('may grow to 90% of the screen, so a long title at large text leaves its actions in view', async () => {
    await renderSheet(baseProps());
    expect(StyleSheet.flatten(screen.getByTestId('demo-sheet').props.style).maxHeight).toBe('90%');
  });

  it('has no header button: Cancel is the footer', async () => {
    await renderSheet(baseProps());
    expect(screen.getAllByRole('button', { name: 'Cancel' })).toHaveLength(1);
  });
});
