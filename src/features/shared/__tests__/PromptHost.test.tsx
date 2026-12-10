import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ThemeProvider } from '@/theme';

import { PromptHost } from '../PromptHost';
import { resetPrompts, showAlert } from '../prompts';

const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

const renderHost = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference="light">
        <PromptHost />
      </ThemeProvider>
    </SafeAreaProvider>,
  );

/**
 * Presses a button, then (iOS) the modal reports it has gone. The modal's dismiss handler is taken before the press:
 * Jest's modal leaves the tree as soon as it is hidden.
 */
const pressAndDismiss = async (buttonID: string, modalID: string) => {
  const onDismiss = screen.getByTestId(modalID).props.onDismiss as () => void;
  await fireEvent.press(screen.getByTestId(buttonID));
  await act(async () => onDismiss());
};

describe('PromptHost', () => {
  afterEach(() => resetPrompts());

  it('draws a confirm as the app dialog, which its Cancel closes', async () => {
    await renderHost();
    expect(screen.queryByTestId('prompt-dialog')).toBeNull();
    await act(async () =>
      showAlert('Delete note?', '“Milk” will be deleted.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive' },
      ]),
    );
    expect(screen.getByTestId('prompt-dialog')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Delete note?' })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('prompt-dialog-cancel'));
    await act(async () => undefined);
    expect(screen.queryByTestId('prompt-dialog')).toBeNull();
  });

  it('runs the chosen button only once the dialog has gone', async () => {
    const onDelete = jest.fn();
    await renderHost();
    await act(async () =>
      showAlert('Delete note?', undefined, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: onDelete },
      ]),
    );
    const onDismiss = screen.getByTestId('prompt-dialog-modal').props.onDismiss as () => void;
    await fireEvent.press(screen.getByTestId('prompt-dialog-destructive'));
    expect(onDelete).not.toHaveBeenCalled();
    await act(async () => onDismiss());
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('prompt-dialog')).toBeNull();
  });

  it('draws a choice of three as the app action sheet, with its message and Cancel', async () => {
    const onSkip = jest.fn();
    await renderHost();
    await act(async () =>
      showAlert('Delete “Vitamins”?', 'It repeats.', [
        { text: 'Skip this one', id: 'skip', onPress: onSkip },
        { text: 'Delete reminder', id: 'delete', style: 'destructive' },
        { text: 'Cancel', style: 'cancel' },
      ]),
    );
    expect(screen.getByTestId('prompt-sheet')).toBeTruthy();
    expect(screen.getByText('It repeats.')).toBeTruthy();
    expect(screen.getByTestId('prompt-sheet-cancel')).toBeTruthy();
    await pressAndDismiss('prompt-sheet-skip', 'sheet-modal');
    expect(onSkip).toHaveBeenCalledTimes(1);
  });

  it('shows queued prompts one after the other', async () => {
    await renderHost();
    await act(async () => {
      showAlert('First', undefined, [{ text: 'OK' }]);
      showAlert('Second', undefined, [{ text: 'OK' }]);
    });
    expect(screen.getByText('First')).toBeTruthy();
    expect(screen.queryByText('Second')).toBeNull();
    await pressAndDismiss('prompt-dialog-default', 'prompt-dialog-modal');
    expect(screen.getByText('Second')).toBeTruthy();
  });
});
