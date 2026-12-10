import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { Platform, StyleSheet, Text } from 'react-native';
import * as Reanimated from 'react-native-reanimated';
import Animated from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ThemeProvider } from '@/theme';

import { BottomSheetContainer } from '../BottomSheetContainer';

const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

type SheetOptions = Partial<Omit<ComponentProps<typeof BottomSheetContainer>, 'children'>>;

const renderSheet = (onClose = jest.fn(), options: SheetOptions = { actionLabel: 'Done' }) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference="light">
        <BottomSheetContainer visible testID="test-sheet" title="Pick one" onClose={onClose} {...options}>
          {(list) => <Animated.FlatList {...list} testID="test-list" data={['a']} renderItem={({ item }) => <Text>{item}</Text>} />}
        </BottomSheetContainer>
      </ThemeProvider>
    </SafeAreaProvider>,
  );

describe('BottomSheet', () => {
  afterEach(() => jest.restoreAllMocks());

  it('shows a grab handle above the title, hidden from assistive tech', async () => {
    await renderSheet();
    const handle = screen.getByTestId('sheet-handle', { includeHiddenElements: true });
    expect(handle.props.accessibilityElementsHidden).toBe(true);
    expect(screen.getByText('Pick one')).toBeTruthy();
  });

  it('closes from its button, the dimmed area, Android back and the VoiceOver escape gesture', async () => {
    const onClose = jest.fn();
    await renderSheet(onClose);
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    await fireEvent.press(screen.getByTestId('sheet-backdrop', { includeHiddenElements: true }));
    await fireEvent(screen.getByTestId('sheet-modal'), 'requestClose');
    await fireEvent(screen.getByTestId('test-sheet'), 'accessibilityEscape');
    expect(onClose).toHaveBeenCalledTimes(4);
  });

  it('hands the list what it needs to pull the sheet down from the top: scroll events, no bounce', async () => {
    await renderSheet();
    const list = screen.getByTestId('test-list');
    expect(list.props.bounces).toBe(false);
    expect(list.props.scrollEventThrottle).toBe(16);
    expect(list.props.onScroll).toBeDefined();
  });

  it('the modal does not animate (the dim is there at once, only the panel slides), with or without Reduce Motion', async () => {
    await renderSheet();
    expect(screen.getByTestId('sheet-modal').props.animationType).toBe('none');
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
    await renderSheet();
    expect(screen.getByTestId('sheet-modal').props.animationType).toBe('none');
  });

  it('stays up while it closes and goes once the panel is down; Android then reports it has gone', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const onDismiss = jest.fn();
    const ui = (visible: boolean) => (
      <SafeAreaProvider initialMetrics={metrics}>
        <ThemeProvider preference="light">
          <BottomSheetContainer visible={visible} testID="test-sheet" title="Pick one" onClose={jest.fn()} onDismiss={onDismiss}>
            {(list) => <Animated.FlatList {...list} data={['a']} renderItem={({ item }) => <Text>{item}</Text>} />}
          </BottomSheetContainer>
        </ThemeProvider>
      </SafeAreaProvider>
    );
    const { rerender } = await render(ui(true));
    await fireEvent(screen.getByTestId('test-sheet'), 'layout', { nativeEvent: { layout: { height: 300 } } });
    await rerender(ui(false));
    // Reanimated's jest mock finishes animations at once.
    expect(screen.queryByTestId('test-sheet')).toBeNull();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('without an action label has no header button; shows a subtitle under the title and a footer under the list', async () => {
    await renderSheet(jest.fn(), {
      subtitle: <Text>Groceries</Text>,
      footer: <Text>Cancel row</Text>,
      titleLines: 2,
    });
    expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
    expect(screen.getByText('Groceries')).toBeTruthy();
    expect(screen.getByText('Cancel row')).toBeTruthy();
    expect(screen.getByText('Pick one').props.numberOfLines).toBe(2);
  });

  it('is capped at 75% of the screen unless told otherwise', async () => {
    await renderSheet();
    expect(StyleSheet.flatten(screen.getByTestId('test-sheet').props.style).maxHeight).toBe('75%');
    await renderSheet(jest.fn(), { maxHeight: '90%' });
    expect(StyleSheet.flatten(screen.getByTestId('test-sheet').props.style).maxHeight).toBe('90%');
  });

  it('draws a separator under the header only when divided', async () => {
    await renderSheet();
    expect(screen.queryByTestId('sheet-divider', { includeHiddenElements: true })).toBeNull();
    await renderSheet(jest.fn(), { divided: true });
    expect(screen.getByTestId('sheet-divider', { includeHiddenElements: true })).toBeTruthy();
  });

  it('reports when it has finished closing (iOS)', async () => {
    const onDismiss = jest.fn();
    await renderSheet(jest.fn(), { onDismiss });
    await fireEvent(screen.getByTestId('sheet-modal'), 'dismiss');
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
