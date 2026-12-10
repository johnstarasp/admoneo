import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';

import { getColors, ThemeProvider } from '@/theme';

import { PromptDialog } from '../PromptDialog';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));

type Props = ComponentProps<typeof PromptDialog>;

const renderDialog = async (overrides: Partial<Props> = {}) => {
  const props: Props = {
    visible: true,
    testID: 'prompt-dialog',
    title: 'Delete note?',
    message: '“Milk” will be deleted.',
    buttons: [
      { testID: 'prompt-dialog-cancel', label: 'Cancel', tone: 'cancel', onPress: jest.fn() },
      { testID: 'prompt-dialog-destructive', label: 'Delete', tone: 'destructive', onPress: jest.fn() },
    ],
    onRequestClose: jest.fn(),
    onDismiss: jest.fn(),
    cardStyle: null,
    scrimStyle: null,
    ...overrides,
  };
  await render(
    <ThemeProvider preference="light">
      <PromptDialog {...props} />
    </ThemeProvider>,
  );
  return { props };
};

const colors = getColors('light', { platform: 'ios', highContrast: false });

describe('PromptDialog', () => {
  beforeEach(() => {
    mockFontScale = 1;
  });
  afterEach(() => jest.restoreAllMocks());

  it('shows the title as a header, the message, and its buttons in the given order, side by side', async () => {
    const { props } = await renderDialog();
    expect(screen.getByRole('header', { name: 'Delete note?' })).toBeTruthy();
    expect(screen.getByText('“Milk” will be deleted.')).toBeTruthy();
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(['Cancel', 'Delete']);
    expect(StyleSheet.flatten(screen.getByTestId('prompt-dialog-buttons').props.style).flexDirection).toBe('row');
    await fireEvent.press(screen.getByTestId('prompt-dialog-destructive'));
    expect(props.buttons[1].onPress).toHaveBeenCalledTimes(1);
  });

  it('draws Delete in red and Cancel muted', async () => {
    await renderDialog();
    expect(StyleSheet.flatten(screen.getByText('Delete').props.style).color).toBe(colors.alarm);
    expect(StyleSheet.flatten(screen.getByText('Cancel').props.style).color).toBe(colors.textMuted);
  });

  it('is a modal for VoiceOver, and the modal itself does not animate', async () => {
    await renderDialog();
    expect(screen.getByTestId('prompt-dialog').props.accessibilityViewIsModal).toBe(true);
    expect(screen.getByTestId('prompt-dialog-modal').props.animationType).toBe('none');
  });

  it('Back and a tap on the dim call onRequestClose', async () => {
    const { props } = await renderDialog();
    await fireEvent(screen.getByTestId('prompt-dialog-modal'), 'requestClose');
    await fireEvent.press(screen.getByTestId('prompt-dialog-scrim', { includeHiddenElements: true }));
    expect(props.onRequestClose).toHaveBeenCalledTimes(2);
  });

  it('stacks its buttons at large text, the action on top and Cancel last', async () => {
    mockFontScale = 2;
    await renderDialog();
    expect(StyleSheet.flatten(screen.getByTestId('prompt-dialog-buttons').props.style).flexDirection).toBe('column');
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(['Delete', 'Cancel']);
  });

  it('a notice without a message shows only its title and one button', async () => {
    await renderDialog({ message: undefined, buttons: [{ testID: 'prompt-dialog-default', label: 'OK', tone: 'default', onPress: jest.fn() }] });
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(StyleSheet.flatten(screen.getByText('OK').props.style).color).toBe(colors.tint);
  });
});
