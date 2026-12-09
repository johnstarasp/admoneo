import { render } from '@testing-library/react-native';
import type { ComponentProps } from 'react';

import type { ChecklistItem } from '@/domain/notes';
import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';

import { ChecklistEditorContainer } from '../components/ChecklistEditorContainer';

jest.mock('react-native-reorderable-list', () => jest.requireActual('@test/support/reorderable-list-mock'));
const mockRowRenders = jest.fn();
jest.mock('../components/ChecklistItemRow', () => ({
  ChecklistItemRow: (props: { text: string }) => {
    mockRowRenders(props.text);
    return null;
  },
}));

type Props = ComponentProps<typeof ChecklistEditorContainer>;

const handlers = {
  onFocusHandled: jest.fn(),
  onFocusTitle: jest.fn(),
  onAddItemAfter: jest.fn(),
  onEditItem: jest.fn(),
  onDeleteItem: jest.fn(),
  onRemoveItemIfEmpty: jest.fn(),
  onToggleItem: jest.fn(),
  onMoveOpenItem: jest.fn(),
  onUntickAll: jest.fn(),
  onItemFocused: jest.fn(),
};

const fifty: ChecklistItem[] = Array.from({ length: 50 }, (_, i) => ({
  id: `i${i}`,
  text: `item ${i}`,
  done: i >= 45,
}));

const props = (over: Partial<Props> = {}): Props => ({
  items: fifty,
  focusItemId: null,
  focusTitle: false,
  editable: true,
  ...handlers,
  ...over,
});

const wrap = (p: Props) => (
  <ThemeProvider preference="light">
    <ChecklistEditorContainer {...p} />
  </ThemeProvider>
);

describe('ChecklistEditorContainer', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => jest.clearAllMocks());

  it('typing in one item of 50 re-renders only that row', async () => {
    const view = await render(wrap(props()));
    expect(mockRowRenders).toHaveBeenCalledTimes(50);
    mockRowRenders.mockClear();
    // As editItem does: a new object for the edited item only.
    const edited = fifty.map((i) => (i.id === 'i1' ? { ...i, text: 'item 1!' } : i));
    await view.rerender(wrap(props({ items: edited })));
    expect(mockRowRenders.mock.calls).toEqual([['item 1!']]);
    mockRowRenders.mockClear();
    const doneEdited = edited.map((i) => (i.id === 'i47' ? { ...i, text: 'done 47' } : i));
    await view.rerender(wrap(props({ items: doneEdited })));
    expect(mockRowRenders.mock.calls).toEqual([['done 47']]);
  });

  it('a requested title focus goes to the title and is marked handled', async () => {
    await render(wrap(props({ focusTitle: true })));
    expect(handlers.onFocusTitle).toHaveBeenCalled();
    expect(handlers.onFocusHandled).toHaveBeenCalled();
  });
});
