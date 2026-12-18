import { fireEvent, render, screen } from '@testing-library/react-native';

import { UndoBar } from '@/features/shared/selection/UndoBar';
import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';

describe('UndoBar', () => {
  beforeAll(() => initI18n('en'));

  it('renders nothing without a message', async () => {
    await render(
      <ThemeProvider preference="light">
        <UndoBar message={null} onUndo={jest.fn()} bottom={0} />
      </ThemeProvider>,
    );
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows the message and fires Undo', async () => {
    const onUndo = jest.fn();
    await render(
      <ThemeProvider preference="light">
        <UndoBar message="5 deleted" onUndo={onUndo} bottom={0} />
      </ThemeProvider>,
    );
    expect(screen.getByText('5 deleted')).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(onUndo).toHaveBeenCalledTimes(1);
  });
});
