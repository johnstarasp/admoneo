import { fireEvent, render, screen } from '@testing-library/react-native';

import type { SelectionHeader } from '@/features/shared/selection/selection-header';
import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';

import { HomeHeader } from '../components/HomeHeader';

const header = (over: Partial<SelectionHeader> = {}): SelectionHeader => ({
  selecting: false,
  title: '2 selected',
  allSelected: false,
  onSelect: jest.fn(),
  onCancel: jest.fn(),
  onToggleAll: jest.fn(),
  ...over,
});

const draw = (selection: SelectionHeader) =>
  render(
    <ThemeProvider preference="light">
      <HomeHeader
        subtitle="Thu, Dec 3 · 2 today"
        markSize={28}
        markLift={0}
        onTitleTextLayout={jest.fn()}
        onTitleLayout={jest.fn()}
        selection={selection}
      />
    </ThemeProvider>,
  );

describe('HomeHeader', () => {
  beforeAll(() => initI18n('en'));

  it('not selecting: title, subtitle and a Select button', async () => {
    const s = header();
    await draw(s);
    expect(screen.getByRole('header')).toHaveTextContent('Reminders');
    expect(screen.getByText('Thu, Dec 3 · 2 today')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Select' }));
    expect(s.onSelect).toHaveBeenCalled();
  });

  it('selecting: the count as title, with Cancel and Select all', async () => {
    const s = header({ selecting: true });
    await draw(s);
    expect(screen.getByRole('header')).toHaveTextContent('2 selected');
    expect(screen.queryByText('Thu, Dec 3 · 2 today')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Select all' }));
    expect(s.onCancel).toHaveBeenCalled();
    expect(s.onToggleAll).toHaveBeenCalled();
  });

  it('selecting with everything selected offers Deselect all', async () => {
    await draw(header({ selecting: true, allSelected: true }));
    expect(screen.getByRole('button', { name: 'Deselect all' })).toBeOnTheScreen();
  });
});
