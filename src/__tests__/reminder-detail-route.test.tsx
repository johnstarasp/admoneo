import { render } from '@testing-library/react-native';

import ReminderDetailRoute from '@/app/reminder/[id]/index';

let mockParams: Record<string, string | undefined> = {};
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));
const mockContainer = jest.fn((_props: Record<string, unknown>) => null);
jest.mock('@/features/detail/ReminderDetailScreenContainer', () => ({
  ReminderDetailScreenContainer: (props: Record<string, unknown>) => mockContainer(props),
}));

describe('reminder detail route', () => {
  beforeEach(() => mockContainer.mockClear());

  it('passes the note the detail was opened from to the container', async () => {
    mockParams = { id: 'r1', fromNoteId: 'n1' };
    await render(<ReminderDetailRoute />);
    expect(mockContainer).toHaveBeenLastCalledWith(
      expect.objectContaining({ reminderId: 'r1', fromNoteId: 'n1', focusOccurrenceId: undefined }),
    );
  });

  it('passes no note when the detail was opened from elsewhere, and keeps the alarm focus', async () => {
    mockParams = { id: 'r1', focus: 'done', occurrence: 'o1' };
    await render(<ReminderDetailRoute />);
    expect(mockContainer).toHaveBeenLastCalledWith(
      expect.objectContaining({ reminderId: 'r1', fromNoteId: undefined, focusOccurrenceId: 'o1' }),
    );
  });
});
