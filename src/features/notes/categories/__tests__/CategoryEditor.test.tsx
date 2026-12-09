import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { initI18n } from '@/i18n';
import el from '@/i18n/locales/el.json';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';
import { loggedEvents } from '@test/support/analytics-guard';
import { makeCategory } from '@test/support/fixtures';

import { CATEGORY_ICONS } from '../../constants';
import { CategoryEditorContainer } from '../CategoryEditorContainer';

const mockNotes = {
  categoryNameTaken: jest.fn((..._args: unknown[]) => Promise.resolve(false)),
  createCategory: jest.fn((..._args: unknown[]) => Promise.resolve(makeCategory())),
  updateCategory: jest.fn((..._args: unknown[]) => Promise.resolve()),
  deleteCategory: jest.fn((..._args: unknown[]) => Promise.resolve()),
};
jest.mock('@/services/app-services', () => ({ useServices: () => ({ notes: mockNotes }) }));

const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const onClose = jest.fn();

const renderEditor = (category = null as ReturnType<typeof makeCategory> | null) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference="light">
        <CategoryEditorContainer category={category} onClose={onClose} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );

const save = async () => {
  await act(async () => fireEvent.press(screen.getByRole('button', { name: en.actions.save })));
};

describe('CategoryEditor', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => {
    jest.clearAllMocks();
    mockNotes.categoryNameTaken.mockResolvedValue(false);
  });

  it('offers 12 colour swatches and every icon as radios with labels, one checked', async () => {
    await renderEditor();
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(12 + Object.keys(CATEGORY_ICONS).length);
    for (const r of radios) expect(r.props.accessibilityLabel).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Blue', checked: true })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Tag', checked: true })).toBeTruthy();
    expect(screen.getByTestId('color-group').props.accessibilityRole).toBe('radiogroup');
    expect(screen.getByTestId('icon-group').props.accessibilityRole).toBe('radiogroup');
  });

  it('has an English and a Greek name for every colour and icon', () => {
    for (const lang of [en, el]) {
      const names = lang.categories as unknown as { colors: object; icons: object };
      expect(Object.keys(names.colors)).toHaveLength(12);
      expect(Object.keys(names.icons).sort()).toEqual(Object.keys(CATEGORY_ICONS).sort());
    }
  });

  it('moves the checked state when another swatch is chosen', async () => {
    await renderEditor();
    await fireEvent.press(screen.getByRole('radio', { name: 'Red' }));
    expect(screen.getByRole('radio', { name: 'Red', checked: true })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Blue', checked: true })).toBeNull();
  });

  it('disables Save while the name is blank', async () => {
    await renderEditor();
    const button = () => screen.getByRole('button', { name: en.actions.save });
    expect(button().props.accessibilityState?.disabled).toBe(true);
    await fireEvent.changeText(screen.getByLabelText(en.categories.name), '   ');
    expect(button().props.accessibilityState?.disabled).toBe(true);
    await fireEvent.changeText(screen.getByLabelText(en.categories.name), 'Pets');
    expect(button().props.accessibilityState?.disabled).toBe(false);
  });

  it('creates a category with the chosen look and tracks it without the name', async () => {
    await renderEditor();
    await fireEvent.changeText(screen.getByLabelText(en.categories.name), '  Pets ');
    await fireEvent.press(screen.getByRole('radio', { name: 'Green' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Pet' }));
    await save();
    expect(mockNotes.categoryNameTaken).toHaveBeenCalledWith('Pets', expect.any(Function), undefined);
    expect(mockNotes.createCategory).toHaveBeenCalledWith({ name: 'Pets', color: 'green', icon: 'paw' });
    expect(onClose).toHaveBeenCalled();
    expect(JSON.stringify(loggedEvents())).not.toContain('Pets');
  });

  it('shows an error and does not save a duplicate name', async () => {
    mockNotes.categoryNameTaken.mockResolvedValue(true);
    await renderEditor();
    await fireEvent.changeText(screen.getByLabelText(en.categories.name), 'work');
    await save();
    expect(screen.getByText(en.categories.nameTaken)).toBeTruthy();
    expect(mockNotes.createCategory).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('renaming a default sets the name and keeps the id', async () => {
    const work = makeCategory({ id: 'work', name: null, defaultKey: 'work', color: 'orange', icon: 'briefcase' });
    await renderEditor(work);
    expect(screen.getByLabelText(en.categories.name).props.value).toBe('Work');
    await fireEvent.changeText(screen.getByLabelText(en.categories.name), 'Job');
    await save();
    expect(mockNotes.categoryNameTaken).toHaveBeenCalledWith('Job', expect.any(Function), 'work');
    expect(mockNotes.updateCategory).toHaveBeenCalledWith('work', { name: 'Job', color: 'orange', icon: 'briefcase' });
    expect(mockNotes.createCategory).not.toHaveBeenCalled();
  });

  it('editing a default without renaming leaves the name unset', async () => {
    const work = makeCategory({ id: 'work', name: null, defaultKey: 'work', color: 'orange', icon: 'briefcase' });
    await renderEditor(work);
    await fireEvent.press(screen.getByRole('radio', { name: 'Red' }));
    await save();
    expect(mockNotes.updateCategory).toHaveBeenCalledWith('work', { color: 'red', icon: 'briefcase' });
  });

  it('shows Delete only when editing and confirms before deleting', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const { unmount } = await renderEditor();
    expect(screen.queryByRole('button', { name: en.actions.delete })).toBeNull();
    await unmount();
    await renderEditor(makeCategory({ id: 'x', name: 'Trips' }));
    await fireEvent.press(screen.getByRole('button', { name: en.actions.delete }));
    expect(mockNotes.deleteCategory).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith(en.categories.deleteTitle, en.categories.deleteMessage, expect.any(Array));
    const buttons = alert.mock.calls[0][2] ?? [];
    expect(buttons.map((x) => x.style)).toEqual(['cancel', 'destructive']);
    await act(async () => buttons[1].onPress?.());
    await waitFor(() => expect(mockNotes.deleteCategory).toHaveBeenCalledWith('x'));
    expect(onClose).toHaveBeenCalled();
    alert.mockRestore();
  });

  it('Cancel closes without saving', async () => {
    await renderEditor();
    await fireEvent.press(screen.getByRole('button', { name: en.actions.cancel }));
    expect(onClose).toHaveBeenCalled();
    expect(mockNotes.createCategory).not.toHaveBeenCalled();
  });
});
