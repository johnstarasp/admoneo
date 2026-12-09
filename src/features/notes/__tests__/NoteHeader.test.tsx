import { render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Platform } from 'react-native';

import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { space, ThemeProvider } from '@/theme';

import { NoteHeader } from '../components/NoteHeader';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));
const mockOptions: Record<string, unknown>[] = [];
jest.mock('expo-router', () => ({
  Stack: {
    Screen: ({ options }: { options: Record<string, unknown> }) => {
      mockOptions.push(options);
      return null;
    },
  },
}));

const renderHeader = (action: 'done' | 'more' | 'save') =>
  render(
    <ThemeProvider preference="light">
      <NoteHeader action={action} onDone={jest.fn()} onMore={jest.fn()} onCancel={jest.fn()} onSave={jest.fn()} canSave />
    </ThemeProvider>,
  );

describe('NoteHeader', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => {
    mockOptions.length = 0;
  });

  it('a new note keeps the stack title at the default text size, with Cancel on the left', async () => {
    mockFontScale = 1;
    await renderHeader('save');
    const options = mockOptions.at(-1)!;
    expect(options).not.toHaveProperty('title');
    expect(options.headerLeft).toEqual(expect.any(Function));
  });

  it('on Android, Cancel keeps a gap from the "New note" title beside it; iOS centres the title, so no gap there', async () => {
    mockFontScale = 1;
    const cancelWith = async (os: 'android' | 'ios') => {
      jest.replaceProperty(Platform, 'OS', os);
      mockOptions.length = 0;
      await renderHeader('save');
      const headerLeft = mockOptions.at(-1)!.headerLeft as () => ReactElement;
      await render(<ThemeProvider preference="light">{headerLeft()}</ThemeProvider>);
      return screen.getByRole('button', { name: en.actions.cancel });
    };
    expect(await cancelWith('android')).toHaveStyle({ marginEnd: space.lg });
    expect(await cancelWith('ios')).not.toHaveStyle({ marginEnd: space.lg });
    jest.restoreAllMocks();
  });

  it('a new note drops the title at large text, so it is never cut mid-word between Cancel and Save', async () => {
    mockFontScale = 2;
    await renderHeader('save');
    expect(mockOptions.at(-1)).toMatchObject({ title: '' });
  });

  it('a stored note sets neither a title nor a left button', async () => {
    mockFontScale = 2;
    await renderHeader('more');
    const options = mockOptions.at(-1)!;
    expect(options).not.toHaveProperty('title');
    expect(options).not.toHaveProperty('headerLeft');
  });
});
