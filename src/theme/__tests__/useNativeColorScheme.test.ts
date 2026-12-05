import { renderHook } from '@testing-library/react-native';
import { Appearance } from 'react-native';

import type { ThemePreference } from '../ThemeProvider';
import { useNativeColorScheme } from '../useNativeColorScheme';

describe('useNativeColorScheme', () => {
  afterEach(() => jest.restoreAllMocks());

  it('makes native dialogs, pickers and the keyboard follow the in-app theme', async () => {
    const set = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => undefined);
    const { rerender } = await renderHook(({ pref }: { pref: ThemePreference }) => useNativeColorScheme(pref), {
      initialProps: { pref: 'dark' },
    });
    expect(set).toHaveBeenLastCalledWith('dark');
    await rerender({ pref: 'light' });
    expect(set).toHaveBeenLastCalledWith('light');
    await rerender({ pref: 'system' });
    expect(set).toHaveBeenLastCalledWith('unspecified');
  });
});
