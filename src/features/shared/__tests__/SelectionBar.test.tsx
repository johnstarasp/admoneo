import { fireEvent, render, screen } from '@testing-library/react-native';

import { SelectionBar } from '@/features/shared/selection/SelectionBar';
import type { SelectionBarAction } from '@/features/shared/selection/selection-bar-action';
import { ThemeProvider } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

jest.mock('@/theme/useTextScale', () => ({
  ...jest.requireActual<object>('@/theme/useTextScale'),
  useTextScale: jest.fn(() => ({ fontScale: 1, isEnlarged: false, isLarge: false })),
}));

const actions = (over: Partial<SelectionBarAction> = {}): SelectionBarAction[] => [
  { key: 'done', label: 'Mark done', icon: 'check', onPress: jest.fn(), ...over },
  { key: 'delete', label: 'Delete', icon: 'trash', destructive: true, onPress: jest.fn() },
];

const draw = (list: SelectionBarAction[]) =>
  render(
    <ThemeProvider preference="light">
      <SelectionBar actions={list} bottom={40} />
    </ThemeProvider>,
  );

describe('SelectionBar', () => {
  it('renders each label and fires its action', async () => {
    const list = actions();
    await draw(list);
    fireEvent.press(screen.getByRole('button', { name: 'Mark done' }));
    expect(list[0].onPress).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Delete')).toBeOnTheScreen();
  });

  it('a disabled action does not fire', async () => {
    const list = actions({ disabled: true });
    await draw(list);
    const button = screen.getByRole('button', { name: 'Mark done' });
    expect(button).toBeDisabled();
    fireEvent.press(button);
    expect(list[0].onPress).not.toHaveBeenCalled();
  });

  it('with large text shows icons only, keeping the labels for assistive tech', async () => {
    jest.mocked(useTextScale).mockReturnValue({ fontScale: 2, isEnlarged: true, isLarge: true });
    await draw(actions());
    expect(screen.queryByText('Mark done')).toBeNull();
    expect(screen.getByRole('button', { name: 'Mark done' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeOnTheScreen();
  });
});
