import { render } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import type { PanGesture } from 'react-native-gesture-handler';

import { makeNote } from '@test/support/fixtures';

import { DraggableNoteRowContainer } from '../components/DraggableNoteRowContainer';

const mockDrag = jest.fn();
jest.mock('react-native-reorderable-list', () => ({ useReorderableDrag: () => mockDrag }));

const mockHold = { tag: 'hold' };
const mockUseHold = jest.fn((onDragStart: unknown, _pan: unknown) => (onDragStart ? mockHold : undefined));
jest.mock('../use-handle-drag-hold', () => ({
  useHandleDragHold: (onDragStart: unknown, pan: unknown) => mockUseHold(onDragStart, pan),
}));

let mockRowProps: Record<string, unknown> = {};
jest.mock('../components/NoteRowContainer', () => ({
  NoteRowContainer: (props: Record<string, unknown>) => {
    mockRowProps = props;
    return null;
  },
}));

const pan = { tag: 'rest-pan' } as unknown as PanGesture;
const props = (over: Partial<ComponentProps<typeof DraggableNoteRowContainer>> = {}) => ({
  note: makeNote({ id: 'n1' }),
  category: undefined,
  canDrag: true,
  dragPan: pan,
  hasUpcomingReminder: false,
  section: 'rest' as const,
  isFirst: true,
  isLast: false,
  onOpen: jest.fn(),
  onShowActions: jest.fn(),
  noteActions: { onTogglePin: jest.fn(), onMakeReminder: jest.fn(), onToggleArchive: jest.fn(), onDelete: jest.fn(), onSelect: jest.fn() },
  swipeGroup: { willOpen: jest.fn(), closed: jest.fn(), closeOpen: jest.fn() },
  onMoveStep: jest.fn(),
  ...over,
});

describe('DraggableNoteRowContainer', () => {
  beforeEach(() => mockUseHold.mockClear());

  it("holds the handle to start the list's drag, alongside the list's own pan", async () => {
    await render(<DraggableNoteRowContainer {...props()} />);
    expect(mockUseHold).toHaveBeenCalledWith(mockDrag, pan);
    expect(mockRowProps.dragHold).toBe(mockHold);
    expect(mockRowProps.onMoveStep).toBeDefined();
  });

  it('gives no handle and no moves while dragging is off', async () => {
    await render(<DraggableNoteRowContainer {...props({ canDrag: false })} />);
    expect(mockUseHold).toHaveBeenCalledWith(undefined, pan);
    expect(mockRowProps.dragHold).toBeUndefined();
    expect(mockRowProps.onMoveStep).toBeUndefined();
  });
});
