import { fireEvent, render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme';

import { SectionHeader } from '../components/SectionHeader';

describe('SectionHeader', () => {
  it('renders an optional trailing action that fires', async () => {
    const onPress = jest.fn();
    await render(
      <ThemeProvider preference="light">
        <SectionHeader title="Today" action={{ label: 'Select all', onPress }} />
      </ThemeProvider>,
    );
    expect(screen.getByRole('header')).toHaveTextContent('Today');
    fireEvent.press(screen.getByRole('button', { name: 'Select all, Today' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('has no button without an action', async () => {
    await render(
      <ThemeProvider preference="light">
        <SectionHeader title="Today" />
      </ThemeProvider>,
    );
    expect(screen.queryByRole('button')).toBeNull();
  });
});
