import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DEFAULT_SETTINGS } from '@/data/settings';
import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';
import { pressPromptButton, shownPrompt } from '@test/support/prompts';

import { SettingsScreenContainer as SettingsScreen } from '../SettingsScreenContainer';
import type { AccountViewModel, SettingsViewModel } from '../use-settings-view-model';

const signedOut = (): AccountViewModel => ({
  signedIn: false,
  status: en.account.notBackedUp,
  scope: null,
  appleAvailable: true,
  busy: false,
  syncing: false,
  error: null,
  signIn: jest.fn(),
  syncNow: jest.fn(),
  signOut: jest.fn(),
  deleteAccount: jest.fn(),
});

let mockVm: SettingsViewModel = {
  settings: DEFAULT_SETTINGS,
  setTheme: jest.fn(),
  setLanguage: jest.fn(),
  setDefaultAlertMode: jest.fn(),
  setDefaultSnooze: jest.fn(),
  alertModeOptions: ['notification'],
  notificationPermission: 'denied',
  alarmStatus: 'on',
  openNotificationSettings: jest.fn(),
  openAlarmSettings: jest.fn(),
  diagnosticsEnabled: false,
  setDiagnosticsEnabled: jest.fn(),
  lockScreenCountdownSupported: false,
  setLockScreenCountdown: jest.fn(),
  smokeTest: null,
  privacyPolicyUrl: 'https://example.invalid/privacy',
  version: '1.0.0',
  account: signedOut(),
};
jest.mock('../use-settings-view-model', () => ({ useSettingsViewModel: () => mockVm }));

const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

describe('SettingsScreen', () => {
  beforeAll(() => initI18n('en'));

  describe('Notifications row', () => {
    const ui = (
      <SafeAreaProvider initialMetrics={metrics}>
        <ThemeProvider preference="light">
          <SettingsScreen />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    it('denied: one pressable row "Notifications  Off — Open Settings" with the reason below and no separate chip', async () => {
      const openNotificationSettings = jest.fn();
      mockVm = { ...mockVm, notificationPermission: 'denied', openNotificationSettings };
      await render(ui);
      const row = screen.getByRole('button', {
        name: `${en.settings.notifications}, ${en.settings.notificationsOff}`,
      });
      // Label and status sit inside the same row.
      expect(within(row).getByText(en.settings.notifications)).toBeTruthy();
      expect(within(row).getByText(en.settings.notificationsOff)).toBeTruthy();
      expect(screen.getByText(en.settings.notificationsDenied)).toBeTruthy();
      // The old full-width "Open Settings" chip is gone.
      expect(screen.queryByRole('button', { name: 'Open Settings' })).toBeNull();
      expect(screen.queryByText('Open Settings')).toBeNull();
      await fireEvent.press(row);
      expect(openNotificationSettings).toHaveBeenCalledTimes(1);
    });

    it('granted: "Notifications  On" on one row, still opening the settings, without the denied hint', async () => {
      const openNotificationSettings = jest.fn();
      mockVm = { ...mockVm, notificationPermission: 'granted', openNotificationSettings };
      await render(ui);
      const row = screen.getByRole('button', { name: `${en.settings.notifications}, ${en.settings.notificationsOn}` });
      expect(within(row).getByText(en.settings.notificationsOn)).toBeTruthy();
      expect(screen.queryByText(en.settings.notificationsDenied)).toBeNull();
      await fireEvent.press(row);
      expect(openNotificationSettings).toHaveBeenCalledTimes(1);
    });

    it('not asked yet: says so on the row, without the denied hint', async () => {
      mockVm = { ...mockVm, notificationPermission: 'undetermined' };
      await render(ui);
      expect(
        screen.getByRole('button', { name: `${en.settings.notifications}, ${en.settings.notificationsNotAsked}` }),
      ).toBeTruthy();
      expect(screen.queryByText(en.settings.notificationsDenied)).toBeNull();
    });
  });

  it('has no colour section or palette choice', async () => {
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <ThemeProvider preference="light">
          <SettingsScreen />
        </ThemeProvider>
      </SafeAreaProvider>,
    );
    expect(screen.queryByText(/colou?r|χρώμα/i)).toBeNull();
    expect(screen.queryByText(/orange|periwinkle|πορτοκαλί|λεβάντα/i)).toBeNull();
  });

  it('has a Privacy section whose switch turns diagnostics on and off', async () => {
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <ThemeProvider preference="light">
          <SettingsScreen />
        </ThemeProvider>
      </SafeAreaProvider>,
    );
    expect(screen.getByLabelText(en.settings.privacy)).toBeTruthy();
    const toggle = screen.getByRole('switch', { name: en.settings.shareDiagnostics });
    expect(toggle.props.value).toBe(false);
    await fireEvent(toggle, 'valueChange', true);
    expect(mockVm.setDiagnosticsEnabled).toHaveBeenCalledWith(true);
  });

  it('gives the diagnostics switch an id, so UI tests reach it on Android too (no "0"/"1" value text there)', async () => {
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <ThemeProvider preference="light">
          <SettingsScreen />
        </ThemeProvider>
      </SafeAreaProvider>,
    );
    expect(screen.getByTestId('diagnostics-switch')).toBe(
      screen.getByRole('switch', { name: en.settings.shareDiagnostics }),
    );
  });

  describe('Lock Screen countdown switch', () => {
    const ui = (
      <SafeAreaProvider initialMetrics={metrics}>
        <ThemeProvider preference="light">
          <SettingsScreen />
        </ThemeProvider>
      </SafeAreaProvider>
    );
    afterEach(() => {
      mockVm = { ...mockVm, lockScreenCountdownSupported: false };
    });

    it('is offered where Live Activities exist, on by default, with what it does', async () => {
      mockVm = { ...mockVm, lockScreenCountdownSupported: true, settings: DEFAULT_SETTINGS };
      await render(ui);
      const toggle = screen.getByRole('switch', { name: en.lockCountdown.setting });
      expect(toggle.props.value).toBe(true);
      expect(screen.getByText(en.lockCountdown.settingHint)).toBeTruthy();
      expect(screen.getByTestId('lock-screen-countdown-switch')).toBe(toggle);
      await fireEvent(toggle, 'valueChange', false);
      expect(mockVm.setLockScreenCountdown).toHaveBeenCalledWith(false);
    });

    it('is hidden where there are no Live Activities (Android, older iOS)', async () => {
      await render(ui);
      expect(screen.queryByRole('switch', { name: en.lockCountdown.setting })).toBeNull();
    });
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

  describe('Alarms status row', () => {
    const ui = (
      <SafeAreaProvider initialMetrics={metrics}>
        <ThemeProvider preference="light">
          <SettingsScreen />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    it('shows On when alarms are allowed', async () => {
      mockVm = { ...mockVm, alarmStatus: 'on' };
      await render(ui);
      expect(screen.getByText(en.settings.alarms)).toBeTruthy();
      expect(screen.getByText(en.settings.alarmsOn)).toBeTruthy();
    });

    it('shows Off with a link to the alarm settings when alarms are denied', async () => {
      const openNotificationSettings = jest.fn();
      const openAlarmSettings = jest.fn();
      mockVm = { ...mockVm, alarmStatus: 'off', openNotificationSettings, openAlarmSettings };
      await render(ui);
      await fireEvent.press(screen.getByRole('link', { name: `${en.settings.alarms}, ${en.settings.alarmsOff}` }));
      expect(openAlarmSettings).toHaveBeenCalledTimes(1);
      expect(openNotificationSettings).not.toHaveBeenCalled();
    });

    describe('on Android', () => {
      beforeEach(() => jest.replaceProperty(Platform, 'OS', 'android'));
      afterEach(() => jest.restoreAllMocks());

      it('shows On', async () => {
        mockVm = { ...mockVm, alarmStatus: 'on' };
        await render(ui);
        expect(screen.getByText(en.settings.alarmsOn)).toBeTruthy();
      });

      it('shows Off — Open Settings as a link to the alarm settings', async () => {
        const openAlarmSettings = jest.fn();
        mockVm = { ...mockVm, alarmStatus: 'off', openAlarmSettings };
        await render(ui);
        await fireEvent.press(screen.getByRole('link', { name: `${en.settings.alarms}, ${en.settings.alarmsOff}` }));
        expect(openAlarmSettings).toHaveBeenCalledTimes(1);
      });

      it('says alarms are not available on this device (not iPhone)', async () => {
        mockVm = { ...mockVm, alarmStatus: 'unavailable' };
        await render(ui);
        expect(screen.getByText(en.settings.alarmsUnavailable)).toBeTruthy();
      });
    });

    it('shows that alarms are asked for later when not set up yet', async () => {
      mockVm = { ...mockVm, alarmStatus: 'notAsked' };
      await render(ui);
      expect(screen.getByText(en.settings.alarmsNotAsked)).toBeTruthy();
    });

    it('says alarms are not available on this iPhone below iOS 26', async () => {
      mockVm = { ...mockVm, alarmStatus: 'unavailable' };
      await render(ui);
      expect(screen.getByText(Platform.OS === 'ios' ? en.settings.alarmsUnavailableIos : en.settings.alarmsUnavailable)).toBeTruthy();
    });
  });

  describe('Account section', () => {
    const ui = (
      <SafeAreaProvider initialMetrics={metrics}>
        <ThemeProvider preference="light">
          <SettingsScreen />
        </ThemeProvider>
      </SafeAreaProvider>
    );
    afterEach(() => jest.restoreAllMocks());

    it('signed out: Not backed up, why to sign in, and the Apple and Google buttons', async () => {
      const account = signedOut();
      mockVm = { ...mockVm, account };
      await render(ui);
      expect(screen.getByLabelText(en.settings.account)).toBeTruthy();
      expect(screen.getByText(en.account.notBackedUp)).toBeTruthy();
      expect(screen.getByText(en.account.signedOutHint)).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: en.account.signInWithGoogle }));
      expect(account.signIn).toHaveBeenCalledWith('google');
      await fireEvent.press(screen.getByTestId('apple-sign-in'));
      expect(account.signIn).toHaveBeenCalledWith('apple');
      expect(screen.queryByRole('button', { name: en.account.signOut })).toBeNull();
    });

    it('hides the Apple button when Sign in with Apple is not available', async () => {
      mockVm = { ...mockVm, account: { ...signedOut(), appleAvailable: false } };
      await render(ui);
      expect(screen.queryByTestId('apple-sign-in')).toBeNull();
      expect(screen.getByRole('button', { name: en.account.signInWithGoogle })).toBeTruthy();
    });

    it('shows a sign-in error as an alert', async () => {
      mockVm = { ...mockVm, account: { ...signedOut(), error: en.account.signInFailed } };
      await render(ui);
      expect(screen.getByRole('alert')).toBeTruthy();
      expect(screen.getByText(en.account.signInFailed)).toBeTruthy();
    });

    it('signed in: status, Sync now, and Sign out after a confirm that says reminders stay', async () => {
      const account = { ...signedOut(), signedIn: true, status: 'Backed up · last sync just now', scope: en.account.scope };
      mockVm = { ...mockVm, account };
      await render(ui);
      expect(screen.getByText('Backed up · last sync just now')).toBeTruthy();
      expect(screen.getByText(en.account.scope)).toBeTruthy();
      expect(screen.queryByRole('button', { name: en.account.signInWithGoogle })).toBeNull();
      await fireEvent.press(screen.getByRole('button', { name: en.account.syncNow }));
      expect(account.syncNow).toHaveBeenCalled();

      await fireEvent.press(screen.getByRole('button', { name: en.account.signOut }));
      expect(shownPrompt()).toMatchObject({ title: en.account.signOutTitle, message: en.account.signOutMessage });
      expect(account.signOut).not.toHaveBeenCalled();
      await pressPromptButton(en.account.signOutConfirm);
      expect(account.signOut).toHaveBeenCalledTimes(1);
    });

    it('Delete account asks a destructive confirm first', async () => {
      const account = { ...signedOut(), signedIn: true, status: en.account.syncing };
      mockVm = { ...mockVm, account };
      await render(ui);
      const askDelete = () => fireEvent.press(screen.getByRole('button', { name: en.account.deleteAccount }));
      await askDelete();
      expect(shownPrompt()).toMatchObject({ title: en.account.deleteTitle, message: en.account.deleteMessage });
      expect(shownPrompt()!.buttons.find((b) => b.text === en.account.deleteConfirm)?.style).toBe('destructive');
      await pressPromptButton(en.actions.cancel);
      expect(account.deleteAccount).not.toHaveBeenCalled();
      await askDelete();
      await pressPromptButton(en.account.deleteConfirm);
      expect(account.deleteAccount).toHaveBeenCalledTimes(1);
    });

    it('while an account action runs: shows progress and disables every account button', async () => {
      const account = { ...signedOut(), signedIn: true, busy: true, status: en.account.syncing };
      mockVm = { ...mockVm, account };
      await render(ui);
      expect(screen.getByLabelText(en.account.working)).toBeTruthy();
      for (const name of [en.account.syncNow, en.account.signOut, en.account.deleteAccount]) {
        expect(screen.getByRole('button', { name, disabled: true })).toBeTruthy();
      }
      mockVm = { ...mockVm, account: { ...signedOut(), busy: true } };
      await render(ui);
      expect(screen.getByRole('button', { name: en.account.signInWithGoogle, disabled: true })).toBeTruthy();
      await fireEvent.press(screen.getByTestId('apple-sign-in'));
      expect(mockVm.account.signIn).not.toHaveBeenCalled();
    });
  });
});
