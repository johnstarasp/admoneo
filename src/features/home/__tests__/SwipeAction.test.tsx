import { fireEvent, render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme';

import { SwipeAction } from '../components/SwipeAction';

describe('SwipeAction', () => {
  it('a pressable action is a button named by its label', async () => {
    const onPress = jest.fn();
    await render(
      <ThemeProvider preference="light">
        <SwipeAction icon="trash" label="Delete" bg="alarm" onPress={onPress} />
      </ThemeProvider>,
    );
    await fireEvent.press(screen.getByLabelText('Delete'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('a visual-only action (a full swipe does it) is hidden from VoiceOver and TalkBack: the row has the action', async () => {
    await render(
      <ThemeProvider preference="light">
        <SwipeAction icon="pin" label="Pin" bg="tint" />
      </ThemeProvider>,
    );
    expect(screen.queryByText('Pin')).toBeNull();
    const visual = screen.getByText('Pin', { includeHiddenElements: true });
    expect(visual).toBeTruthy();
  });
});
