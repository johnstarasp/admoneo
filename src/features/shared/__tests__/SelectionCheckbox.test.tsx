import { render, screen } from '@testing-library/react-native';

import { SelectionCheckbox } from '@/features/shared/selection/SelectionCheckbox';
import { ThemeProvider } from '@/theme';

describe('SelectionCheckbox', () => {
  it('shows a check only when checked', async () => {
    const { rerender } = await render(
      <ThemeProvider preference="light">
        <SelectionCheckbox checked />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('selection-check', { includeHiddenElements: true })).toBeOnTheScreen();
    await rerender(
      <ThemeProvider preference="light">
        <SelectionCheckbox checked={false} />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId('selection-check', { includeHiddenElements: true })).toBeNull();
  });
});
