import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { createRef, type ComponentProps, type ComponentRef, type ReactNode } from 'react';
import { Text, type TextInput } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';
import { makeCategory } from '@test/support/fixtures';

import { NOTE_KEYBOARD_OFFSET } from '../constants';
import { NoteScreen } from '../NoteScreen';

// Renders the header's sides in place, so the test can see Done, Cancel and Save; counts header updates.
let mockHeaderRenders = 0;
jest.mock('expo-router', () => ({
  Stack: {
    Screen: ({ options }: { options?: { headerLeft?: () => ReactNode; headerRight?: () => ReactNode } }) => {
      mockHeaderRenders += 1;
      return (
        <>
          {options?.headerLeft?.() ?? null}
          {options?.headerRight?.() ?? null}
        </>
      );
    },
  },
}));
jest.mock('react-native-reorderable-list', () => jest.requireActual('@test/support/reorderable-list-mock'));
jest.mock('expo-symbols', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SymbolView: (props: { name: { ios: string } }) => <View testID={`symbol-${props.name.ios}`} /> };
});

const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

const work = makeCategory({ id: 'work', name: 'Work', color: 'orange', icon: 'briefcase' });
const groceries = makeCategory({ id: 'groc', name: 'Shop', color: 'green', icon: 'cart' });

type Props = ComponentProps<typeof NoteScreen>;

const baseProps = (over: Partial<Props> = {}): Props => ({
  title: 'Groceries',
  body: 'Milk\nEggs',
  titleRef: createRef<ComponentRef<typeof TextInput>>(),
  bodyRef: createRef<ComponentRef<typeof TextInput>>(),
  onSubmitTitle: jest.fn(),
  onChangeTitle: jest.fn(),
  onChangeBody: jest.fn(),
  headerAction: 'more',
  onDone: jest.fn(),
  onCancel: jest.fn(),
  onSave: jest.fn(),
  canSave: false,
  showActions: true,
  onMore: jest.fn(),
  moreSheet: { visible: false, kind: 'text', onConvert: jest.fn(), onClose: jest.fn(), onDismiss: jest.fn() },
  checklist: null,
  bodyEditable: true,
  categories: [work, groceries],
  category: work,
  onChangeCategory: jest.fn(),
  pinned: false,
  archived: false,
  onTogglePin: jest.fn(),
  onToggleArchive: jest.fn(),
  onDelete: jest.fn(),
  onMakeReminder: jest.fn(),
  reminders: null,
  ...over,
});

const renderScreen = (props: Props) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference="light">
        <NoteScreen {...props} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );

describe('NoteScreen', () => {
  beforeAll(() => initI18n('en'));

  it('shows the title and body in their fields and reports typing', async () => {
    const props = baseProps();
    await renderScreen(props);
    expect(screen.getByDisplayValue('Groceries')).toBeTruthy();
    expect(screen.getByDisplayValue('Milk\nEggs')).toBeTruthy();
    await fireEvent.changeText(screen.getByDisplayValue('Groceries'), 'Shopping');
    expect(props.onChangeTitle).toHaveBeenCalledWith('Shopping');
    await fireEvent.changeText(screen.getByDisplayValue('Milk\nEggs'), 'Milk');
    expect(props.onChangeBody).toHaveBeenCalledWith('Milk');
  });

  it('limits the title to 200 characters and the body to 10000', async () => {
    await renderScreen(baseProps());
    expect(screen.getByDisplayValue('Groceries').props.maxLength).toBe(200);
    expect(screen.getByDisplayValue('Milk\nEggs').props.maxLength).toBe(10000);
  });

  it('wraps a long title onto more lines, while Return still moves on instead of adding a line', async () => {
    const props = baseProps();
    await renderScreen(props);
    const title = screen.getByDisplayValue('Groceries');
    expect(title.props.multiline).toBe(true);
    expect(title.props.scrollEnabled).toBe(false);
    expect(title.props.submitBehavior).toBe('submit');
    expect(title.props.maxLength).toBe(200);
    await fireEvent(title, 'submitEditing');
    expect(props.onSubmitTitle).toHaveBeenCalled();
  });

  it('shows Done in the header instead of More when asked; Done reports a press', async () => {
    const props = baseProps({ headerAction: 'done' });
    await renderScreen(props);
    expect(screen.queryByRole('button', { name: en.notes.moreActions })).toBeNull();
    await fireEvent.press(screen.getByText(en.actions.done));
    expect(props.onDone).toHaveBeenCalled();
  });

  it('shows More in the header otherwise; More reports a press', async () => {
    const props = baseProps({ headerAction: 'more' });
    await renderScreen(props);
    expect(screen.queryByText(en.actions.done)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: en.notes.moreActions }));
    expect(props.onMore).toHaveBeenCalled();
  });

  it.each([
    ['text', en.notes.convertToChecklist],
    ['checklist', en.notes.convertToText],
  ] as const)('the More sheet of a %s note offers %s, and Cancel', async (kind, label) => {
    const props = baseProps();
    const moreSheet = { ...props.moreSheet, visible: true, kind };
    await renderScreen({ ...props, moreSheet });
    expect(screen.getByTestId('note-more-sheet')).toBeTruthy();
    expect(screen.getByText(en.notes.moreActions)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: label }));
    expect(moreSheet.onConvert).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('note-more-sheet-cancel'));
    expect(moreSheet.onClose).toHaveBeenCalled();
  });

  it('keeps the focused field a little above the keyboard, not flush against it', async () => {
    await renderScreen(baseProps());
    expect(screen.getByTestId('note-scroll').props.bottomOffset).toBe(NOTE_KEYBOARD_OFFSET);
    expect(NOTE_KEYBOARD_OFFSET).toBeGreaterThanOrEqual(24);
  });

  it('keeps the same scroll view component for text and checklist, so a convert never swaps it', async () => {
    const view = await renderScreen(baseProps());
    const scroller = () => screen.getByTestId('note-scroll').props.ScrollViewComponent;
    const forText = scroller();
    expect(forText).toBeDefined();
    await view.rerender(
      <SafeAreaProvider initialMetrics={metrics}>
        <ThemeProvider preference="light">
          <NoteScreen {...baseProps({ checklist: <Text>list</Text> })} />
        </ThemeProvider>
      </SafeAreaProvider>,
    );
    expect(scroller()).toBe(forText);
  });

  it('makes the body read-only while a convert is running', async () => {
    await renderScreen(baseProps({ bodyEditable: false }));
    expect(screen.getByLabelText(en.notes.bodyPlaceholder).props.editable).toBe(false);
  });

  it('shows the checklist instead of the body for a checklist note', async () => {
    await renderScreen(baseProps({ checklist: <Text testID="checklist-slot">list</Text> }));
    expect(screen.getByTestId('checklist-slot')).toBeTruthy();
    expect(screen.queryByLabelText(en.notes.bodyPlaceholder)).toBeNull();
    expect(screen.getByDisplayValue('Groceries')).toBeTruthy();
  });

  it('does not update the header options while typing', async () => {
    const props = baseProps({ headerAction: 'done' });
    const view = await renderScreen(props);
    const before = mockHeaderRenders;
    await view.rerender(
      <SafeAreaProvider initialMetrics={metrics}>
        <ThemeProvider preference="light">
          <NoteScreen {...props} title="Groceries!" body="Milk\nEggs\nBread" />
        </ThemeProvider>
      </SafeAreaProvider>,
    );
    expect(screen.getByDisplayValue('Groceries!')).toBeTruthy();
    expect(mockHeaderRenders).toBe(before);
  });

  it("shows the chosen category's colour, icon and name", async () => {
    await renderScreen(baseProps());
    const row = screen.getByTestId('note-category-row');
    expect(within(row).getByText('Work')).toBeTruthy();
    expect(within(row).getByTestId('symbol-briefcase.fill')).toBeTruthy();
    expect(within(row).queryByTestId('note-category-dot')).toBeNull();
  });

  it('shows "No category" when there is none', async () => {
    await renderScreen(baseProps({ category: null }));
    const row = screen.getByTestId('note-category-row');
    expect(within(row).getByText(en.notes.noCategory)).toBeTruthy();
    expect(within(row).queryByTestId('note-category-dot')).toBeNull();
  });

  it('opens the category list and reports a choice', async () => {
    const props = baseProps();
    await renderScreen(props);
    await fireEvent.press(screen.getByTestId('note-category-row'));
    const list = screen.getByTestId('category-picker');
    expect(within(list).getByRole('radio', { name: 'Work' }).props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(within(list).getByRole('radio', { name: 'Shop' }));
    expect(props.onChangeCategory).toHaveBeenCalledWith('groc');
    await fireEvent.press(screen.getByTestId('note-category-row'));
    await fireEvent.press(within(screen.getByTestId('category-picker')).getByRole('radio', { name: en.notes.noCategory }));
    expect(props.onChangeCategory).toHaveBeenCalledWith(null);
  });

  it('offers Pin, Archive and Delete for a live note', async () => {
    const props = baseProps();
    await renderScreen(props);
    await fireEvent.press(screen.getByRole('button', { name: en.notes.pin }));
    await fireEvent.press(screen.getByRole('button', { name: en.notes.archive }));
    await fireEvent.press(screen.getByRole('button', { name: en.actions.delete }));
    expect(props.onTogglePin).toHaveBeenCalled();
    expect(props.onToggleArchive).toHaveBeenCalled();
    expect(props.onDelete).toHaveBeenCalled();
  });

  it('keeps each action label on one line, shrinking it rather than splitting a word (Greek, large text)', async () => {
    await renderScreen(baseProps({ pinned: true }));
    for (const label of [en.notes.unpin, en.notes.archive, en.actions.delete]) {
      const text = screen.getByText(label);
      expect(text.props.numberOfLines).toBe(1);
      expect(text.props.adjustsFontSizeToFit).toBe(true);
      expect(text.props.minimumFontScale).toBeGreaterThan(0);
    }
  });

  it('offers Unpin for a pinned note', async () => {
    await renderScreen(baseProps({ pinned: true }));
    expect(screen.getByRole('button', { name: en.notes.unpin })).toBeTruthy();
  });

  it('offers Make reminder for a live note, with a short visible label', async () => {
    const props = baseProps();
    await renderScreen(props);
    await fireEvent.press(screen.getByRole('button', { name: en.notes.makeReminder }));
    expect(props.onMakeReminder).toHaveBeenCalled();
    expect(screen.getByText(en.notes.reminderAction)).toBeTruthy();
  });

  it('hides Make reminder for an archived note (Ruling 5)', async () => {
    await renderScreen(baseProps({ archived: true }));
    expect(screen.queryByRole('button', { name: en.notes.makeReminder })).toBeNull();
    expect(screen.getByRole('button', { name: en.notes.unarchive })).toBeTruthy();
  });

  it("shows the note's Reminders section below the body", async () => {
    await renderScreen(baseProps({ reminders: <Text testID="reminders-slot">rows</Text> }));
    expect(screen.getByTestId('reminders-slot')).toBeTruthy();
  });

  it('offers Unarchive and no Pin for an archived note', async () => {
    await renderScreen(baseProps({ archived: true }));
    expect(screen.getByRole('button', { name: en.notes.unarchive })).toBeTruthy();
    expect(screen.queryByRole('button', { name: en.notes.pin })).toBeNull();
    expect(screen.queryByRole('button', { name: en.notes.unpin })).toBeNull();
  });

  describe('a new note', () => {
    const newNote = (over: Partial<Props> = {}) =>
      baseProps({ headerAction: 'save', showActions: false, title: '', body: '', ...over });

    it('has Cancel, More and a disabled Save while empty, and no bottom actions', async () => {
      const props = newNote();
      await renderScreen(props);
      expect(screen.getByRole('button', { name: en.actions.save })).toBeDisabled();
      expect(screen.getByRole('button', { name: en.notes.moreActions })).toBeTruthy();
      for (const name of [en.notes.pin, en.notes.makeReminder, en.notes.archive, en.actions.delete]) {
        expect(screen.queryByRole('button', { name })).toBeNull();
      }
      await fireEvent.press(screen.getByRole('button', { name: en.actions.cancel }));
      expect(props.onCancel).toHaveBeenCalled();
    });

    it('Save reports a press once it can save', async () => {
      const props = newNote({ canSave: true, title: 'Shop' });
      await renderScreen(props);
      await fireEvent.press(screen.getByRole('button', { name: en.actions.save }));
      expect(props.onSave).toHaveBeenCalled();
    });
  });
});
