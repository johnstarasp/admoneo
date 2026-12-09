import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import type { Note, NoteCategory } from '@/domain/notes';
import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';
import { CATEGORY_COLORS } from '@/theme/category-colors';
import { makeCategory, makeNote } from '@test/support/fixtures';

import { PinnedNotesCardContainer } from '../components/PinnedNotesCardContainer';

const mockNotes = {
  listNotes: jest.fn<Promise<Note[]>, []>(),
  listCategories: jest.fn<Promise<NoteCategory[]>, []>(() => Promise.resolve([])),
};
jest.mock('@/services/app-services', () => ({ useServices: () => ({ notes: mockNotes }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));

const pinned = (id: string, title: string, pinnedPosition: number, extra: Partial<Note> = {}) =>
  makeNote({ id, title, pinned: true, pinnedPosition, ...extra });

const renderCard = (compact = false) =>
  render(
    <ThemeProvider preference="light">
      <PinnedNotesCardContainer compact={compact} />
    </ThemeProvider>,
  );

const rowTitles = () => screen.queryAllByTestId(/^pinned-note-/).map((r) => r.props.testID);

describe('PinnedNotesCardContainer', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => {
    mockFontScale = 1;
    jest.clearAllMocks();
    mockNotes.listCategories.mockResolvedValue([]);
  });

  const fourPinned = () => [
    pinned('d', 'Delta', 4),
    pinned('b', 'Bravo', 2),
    pinned('a', 'Alpha', 1),
    pinned('c', 'Charlie', 3),
    makeNote({ id: 'x', title: 'Not pinned' }),
  ];

  it('shows 3 pinned notes in their pinned order, and See all, at the default text size', async () => {
    mockNotes.listNotes.mockResolvedValue(fourPinned());
    await renderCard();
    await waitFor(() => expect(rowTitles()).toEqual(['pinned-note-a', 'pinned-note-b', 'pinned-note-c']));
    expect(screen.queryByText('Not pinned')).toBeNull();
    fireEvent.press(screen.getByText('See all notes'));
    expect(router.navigate).toHaveBeenCalledWith('/notes');
  });

  it('shows 1 pinned note and See all at large text', async () => {
    mockFontScale = 2;
    mockNotes.listNotes.mockResolvedValue(fourPinned());
    await renderCard();
    await waitFor(() => expect(rowTitles()).toEqual(['pinned-note-a']));
    expect(screen.getByText('See all notes')).toBeTruthy();
  });

  it('shows 1 pinned note and See all at the default text size while another Home card shows (compact)', async () => {
    mockNotes.listNotes.mockResolvedValue(fourPinned());
    await renderCard(true);
    await waitFor(() => expect(rowTitles()).toEqual(['pinned-note-a']));
    expect(screen.getByText('See all notes')).toBeTruthy();
  });

  it('shows a single pinned note without See all at large text', async () => {
    mockFontScale = 2;
    mockNotes.listNotes.mockResolvedValue([pinned('a', 'Alpha', 1)]);
    await renderCard();
    await waitFor(() => expect(rowTitles()).toEqual(['pinned-note-a']));
    expect(screen.queryByText('See all notes')).toBeNull();
  });

  it('renders nothing when no note is pinned', async () => {
    mockNotes.listNotes.mockResolvedValue([makeNote({ id: 'x', title: 'Plain' })]);
    await renderCard();
    await waitFor(() => expect(mockNotes.listNotes).toHaveBeenCalled());
    expect(screen.toJSON()).toBeNull();
  });

  it('never shows an archived note', async () => {
    mockNotes.listNotes.mockResolvedValue([
      pinned('a', 'Alpha', 1, { archived: true }),
      pinned('b', 'Bravo', 2),
    ]);
    await renderCard();
    await waitFor(() => expect(rowTitles()).toEqual(['pinned-note-b']));
    expect(screen.queryByText('Alpha')).toBeNull();
  });

  it('opens a note, and colours it by its category (grey without one)', async () => {
    mockNotes.listCategories.mockResolvedValue([makeCategory({ id: 'c1', color: 'green' })]);
    mockNotes.listNotes.mockResolvedValue([
      pinned('a', 'Alpha', 1, { categoryId: 'c1' }),
      pinned('b', 'Bravo', 2, { categoryId: 'gone' }),
      pinned('c', '', 3, { body: 'First line\nsecond' }),
    ]);
    await renderCard();
    await waitFor(() => expect(rowTitles()).toHaveLength(3));
    expect(screen.getByText('First line')).toBeTruthy();
    expect(screen.getByTestId('pinned-color-a').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ backgroundColor: CATEGORY_COLORS.green.light })]),
    );
    expect(screen.getByTestId('pinned-color-b').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ backgroundColor: CATEGORY_COLORS.grey.light })]),
    );
    fireEvent.press(screen.getByText('Bravo'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/note/[id]', params: { id: 'b' } });
  });
});
