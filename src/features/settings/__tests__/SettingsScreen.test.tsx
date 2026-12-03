import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DEFAULT_SETTINGS } from '@/data/settings';
import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';

import { SettingsScreen } from '../SettingsScreen';
import type { SettingsViewModel } from '../use-settings-view-model';

let mockVm: SettingsViewModel = {
  settings: DEFAULT_SETTINGS,
  setTheme: jest.fn(),
  setPalette: jest.fn(),
  setLanguage: jest.fn(),
  setDefaultAlertMode: jest.fn(),
  setDefaultSnooze: jest.fn(),
  alertModeOptions: ['notification'],
  notificationPermission: 'denied',
  openSystemSettings: jest.fn(),
  diagnosticsEnabled: false,
  setDiagnosticsEnabled: jest.fn(),
  smokeTest: null,
  privacyPolicyUrl: 'https://example.invalid/privacy',
  version: '1.0.0',
};
jest.mock('../use-settings-view-model', () => ({ useSettingsViewModel: () => mockVm }));

const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

describe('SettingsScreen', () => {
  beforeAll(() => initI18n('en'));

  it('exposes Open Settings as a button', async () => {
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <ThemeProvider preference="light">
          <SettingsScreen />
        </ThemeProvider>
      </SafeAreaProvider>,
    );
    expect(screen.getByRole('button', { name: en.settings.openSettings })).toBeTruthy();
  });

  it('offers the colour palette as radio chips with periwinkle selected by default', async () => {
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <ThemeProvider preference="light">
          <SettingsScreen />
        </ThemeProvider>
      </SafeAreaProvider>,
    );
    expect(screen.getByText(en.settings.palette)).toBeTruthy();
    expect(screen.getByRole('radio', { name: en.settings.palettePeriwinkle, checked: true })).toBeTruthy();
    const orange = screen.getByRole('radio', { name: en.settings.paletteOrange, checked: false });
    await fireEvent.press(orange);
    expect(mockVm.setPalette).toHaveBeenCalledWith('orange');
  });

  it('has a Privacy section whose switch turns diagnostics on and off', async () => {
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <ThemeProvider preference="light">
          <SettingsScreen />
        </ThemeProvider>
      </SafeAreaProvider>,
    );
    expect(screen.getByText(en.settings.privacy)).toBeTruthy();
    const toggle = screen.getByRole('switch', { name: en.settings.shareDiagnostics });
    expect(toggle.props.value).toBe(false);
    await fireEvent(toggle, 'valueChange', true);
    expect(mockVm.setDiagnosticsEnabled).toHaveBeenCalledWith(true);
  });

  it('shows the smoke-test rows only when the build enables them', async () => {
    const ui = (
      <SafeAreaProvider initialMetrics={metrics}>
        <ThemeProvider preference="light">
          <SettingsScreen />
        </ThemeProvider>
      </SafeAreaProvider>
    );
    await render(ui);
    expect(screen.queryByText(en.settings.smokeError)).toBeNull();
    const smokeTest = { sendTestError: jest.fn(), crash: jest.fn(), canCrash: false };
    mockVm = { ...mockVm, smokeTest };
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: en.settings.smokeError }));
    expect(smokeTest.sendTestError).toHaveBeenCalled();
    expect(screen.queryByText(en.settings.smokeCrash)).toBeNull(); // no crash without consent
    mockVm = { ...mockVm, smokeTest: { ...smokeTest, canCrash: true } };
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: en.settings.smokeCrash }));
    expect(smokeTest.crash).toHaveBeenCalled();
  });
});
