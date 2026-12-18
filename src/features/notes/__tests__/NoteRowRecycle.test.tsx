import { render } from '@testing-library/react-native';
import { useLayoutEffect, type ReactElement } from 'react';

import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';
import { makeNote } from '@test/support/fixtures';
import { swipeMethods } from '@test/support/swipeable-mock';

import { NoteRowContainer, type NoteRowContainerProps } from '../components/NoteRowContainer';

jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => jest.requireActual('@test/support/swipeable-mock'));

const noteActions = { onTogglePin: jest.fn(), onMakeReminder: jest.fn(), onToggleArchive: jest.fn(), onDelete: jest.fn(), onSelect: jest.fn() };
const swipeGroup = { willOpen: jest.fn(), closed: jest.fn(), closeOpen: jest.fn() };

/** Notes, before the frame is drawn, how many times a row's swipe has been reset. */
const resetsBeforeDraw: number[] = [];
const FrameProbe = ({ id }: { id: string }) => {
  useLayoutEffect(() => {
    resetsBeforeDraw.push(swipeMethods.reset.mock.calls.length);
  }, [id]);
  return null;
};

const row = (id: string): ReactElement => {
  const props: NoteRowContainerProps = {
    note: makeNote({ id, title: id }),
    category: undefined,
    hasUpcomingReminder: false,
    onOpen: jest.fn(),
    onShowActions: jest.fn(),
    noteActions,
    swipeGroup,
  };
  return (
    <ThemeProvider preference="light">
      <NoteRowContainer {...props} />
      <FrameProbe id={id} />
    </ThemeProvider>
  );
};

describe('NoteRowContainer recycling', () => {
  beforeAll(() => initI18n('en'));

  it('does not reset a freshly mounted row: it starts closed, and a long list mounts hundreds', async () => {
    swipeMethods.reset.mockClear();
    await render(row('a'));
    expect(swipeMethods.reset).not.toHaveBeenCalled();
  });

  it('closes a recycled row before it is drawn with another note, so it never shows open for a frame', async () => {
    const { rerender } = await render(row('a'));
    const before = swipeMethods.reset.mock.calls.length;
    resetsBeforeDraw.length = 0;
    await rerender(row('b'));
    expect(resetsBeforeDraw).toEqual([before + 1]);
  });
});
