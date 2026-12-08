import { render } from '@testing-library/react-native';
import { StatusBar } from 'expo-status-bar';
import * as RN from 'react-native';

import { ThemeProvider, type ThemePreference } from '@/theme';

import { statusBarStyleFor } from '../status-bar-style';
import { ThemedStatusBar } from '../ThemedStatusBar';

jest.mock('expo-status-bar', () => ({ StatusBar: jest.fn(() => null) }));
const mockStatusBar = StatusBar as unknown as jest.Mock;

async function styleFor(preference: ThemePreference, system: 'light' | 'dark') {
  jest.spyOn(RN, 'useColorScheme').mockReturnValue(system);
  mockStatusBar.mockClear();
  await render(
    <ThemeProvider preference={preference}>
      <ThemedStatusBar />
    </ThemeProvider>,
  );
  return mockStatusBar.mock.calls[0][0].style;
}

describe('ThemedStatusBar', () => {
  it.each([
    ['light', 'light', 'dark'],
    ['light', 'dark', 'dark'],
    ['dark', 'light', 'light'],
    ['dark', 'dark', 'light'],
    ['system', 'light', 'dark'],
    ['system', 'dark', 'light'],
  ] as const)('app theme %s on a %s system uses %s status bar content', async (pref, system, expected) => {
    expect(await styleFor(pref, system)).toBe(expected);
  });
});

describe('statusBarStyleFor', () => {
  it('is dark content on light and light content on dark', () => {
    expect(statusBarStyleFor('light')).toBe('dark');
    expect(statusBarStyleFor('dark')).toBe('light');
  });
});
