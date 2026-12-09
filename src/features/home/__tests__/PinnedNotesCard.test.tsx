import { fireEvent, render, screen } from '@testing-library/react-native';

import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';

import { PinnedNotesCard } from '../components/PinnedNotesCard';

const notes = [
  { id: 'a', title: 'Alpha', color: 'green' as const },
  { id: 'b', title: 'A very long pinned note title that will not fit on one line', color: 'grey' as const },
];

const renderCard = (props: Partial<React.ComponentProps<typeof PinnedNotesCard>> = {}) =>
  render(
    <ThemeProvider preference="light">
      <PinnedNotesCard notes={notes} showSeeAll={false} onOpen={jest.fn()} onSeeAll={jest.fn()} {...props} />
    </ThemeProvider>,
  );

describe('PinnedNotesCard', () => {
  beforeAll(() => initI18n('en'));

  it('calls onOpen with the note id when a row is tapped', async () => {
    const onOpen = jest.fn();
    await renderCard({ onOpen });
    fireEvent.press(screen.getByText('Alpha'));
    expect(onOpen).toHaveBeenCalledWith('a');
  });

  it('keeps each title to one line', async () => {
    await renderCard();
    expect(screen.getByText('Alpha').props.numberOfLines).toBe(1);
    expect(screen.getByText(notes[1].title).props.numberOfLines).toBe(1);
  });

  it('shows See all only when asked, and calls onSeeAll', async () => {
    const onSeeAll = jest.fn();
    await renderCard({ onSeeAll });
    expect(screen.queryByText('See all notes')).toBeNull();
    await renderCard({ onSeeAll, showSeeAll: true });
    fireEvent.press(screen.getByText('See all notes'));
    expect(onSeeAll).toHaveBeenCalled();
  });
});
