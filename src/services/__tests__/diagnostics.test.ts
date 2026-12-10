import { logEvent, logScreenView, setAnalyticsCollectionEnabled } from '@react-native-firebase/analytics';
import { crash, deleteUnsentReports, setCrashlyticsCollectionEnabled } from '@react-native-firebase/crashlytics';

import { updateSettings } from '@/data/settings';

import { applyConsentAndTrack, applyDiagnosticsConsent, crashForSmokeTest } from '../diagnostics';
import { isRealDevice } from '../real-device';
import { loggedEvents } from '@test/support/analytics-guard';

beforeEach(() => {
  jest.clearAllMocks();
  // The caller always applies the stored value; enabling re-reads it.
  updateSettings({ diagnosticsConsent: 'granted' });
});
afterAll(() => updateSettings({ diagnosticsConsent: 'unknown' }));

describe('applyDiagnosticsConsent', () => {
  it('enables Crashlytics and Analytics collection when granted', async () => {
    await applyDiagnosticsConsent('granted');
    expect(setCrashlyticsCollectionEnabled).toHaveBeenCalledWith(expect.anything(), true);
    expect(setAnalyticsCollectionEnabled).toHaveBeenCalledWith(expect.anything(), true);
  });

  it('keeps both off on a simulator or emulator even when granted', async () => {
    jest.mocked(isRealDevice).mockReturnValueOnce(false);
    await applyDiagnosticsConsent('granted');
    expect(setCrashlyticsCollectionEnabled).toHaveBeenCalledWith(expect.anything(), false);
    expect(setAnalyticsCollectionEnabled).toHaveBeenCalledWith(expect.anything(), false);
  });

  it.each(['unknown', 'denied'] as const)('disables both when consent is %s', async (consent) => {
    await applyDiagnosticsConsent(consent);
    expect(setCrashlyticsCollectionEnabled).toHaveBeenCalledWith(expect.anything(), false);
    expect(setAnalyticsCollectionEnabled).toHaveBeenCalledWith(expect.anything(), false);
  });

  it('turns collection off again after a runtime switch from granted to denied', async () => {
    await applyDiagnosticsConsent('granted');
    await applyDiagnosticsConsent('denied');
    expect(jest.mocked(setCrashlyticsCollectionEnabled).mock.calls.map((c) => c[1])).toEqual([true, false]);
    expect(jest.mocked(setAnalyticsCollectionEnabled).mock.calls.map((c) => c[1])).toEqual([true, false]);
  });

  it('resolves even if a native call fails, still applying the other SDK', async () => {
    jest.mocked(setCrashlyticsCollectionEnabled).mockRejectedValueOnce(new Error('native unavailable'));
    await expect(applyDiagnosticsConsent('denied')).resolves.toBeUndefined();
    expect(setAnalyticsCollectionEnabled).toHaveBeenCalledWith(expect.anything(), false);
  });

  it('drops cached reports when consent is denied, after collection is off', async () => {
    await applyDiagnosticsConsent('denied', 'granted');
    expect(deleteUnsentReports).toHaveBeenCalledTimes(1);
    expect(jest.mocked(setCrashlyticsCollectionEnabled).mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(deleteUnsentReports).mock.invocationCallOrder[0],
    );
  });

  it('drops cached reports on a cold start with denied consent', async () => {
    await applyDiagnosticsConsent('denied', null);
    expect(deleteUnsentReports).toHaveBeenCalledTimes(1);
  });

  it.each(['unknown', 'denied'] as const)(
    'drops reports collected without consent before enabling on %s -> granted',
    async (previous) => {
      await applyDiagnosticsConsent('granted', previous);
      expect(deleteUnsentReports).toHaveBeenCalledTimes(1);
      expect(jest.mocked(deleteUnsentReports).mock.invocationCallOrder[0]).toBeLessThan(
        jest.mocked(setCrashlyticsCollectionEnabled).mock.invocationCallOrder[0],
      );
      expect(setCrashlyticsCollectionEnabled).toHaveBeenCalledWith(expect.anything(), true);
    },
  );

  it('keeps reports when consent was already granted (cold start or unchanged)', async () => {
    await applyDiagnosticsConsent('granted', null);
    await applyDiagnosticsConsent('granted', 'granted');
    expect(deleteUnsentReports).not.toHaveBeenCalled();
  });

  it('does not enable Crashlytics if dropping pre-consent reports failed', async () => {
    jest.mocked(deleteUnsentReports).mockRejectedValueOnce(new Error('native unavailable'));
    await expect(applyDiagnosticsConsent('granted', 'unknown')).resolves.toBeUndefined();
    expect(setCrashlyticsCollectionEnabled).not.toHaveBeenCalledWith(expect.anything(), true);
    expect(setAnalyticsCollectionEnabled).toHaveBeenCalledWith(expect.anything(), true);
  });
});

describe('applyConsentAndTrack', () => {
  afterEach(() => updateSettings({ diagnosticsConsent: 'unknown' }));

  it.each(['unknown', 'denied'] as const)(
    'on a grant (from %s): enables collection, then logs the grant, then the current screen',
    async (previous) => {
      updateSettings({ diagnosticsConsent: 'granted' });
      await applyConsentAndTrack('granted', previous, () => 'home');
      expect(setAnalyticsCollectionEnabled).toHaveBeenCalledWith(expect.anything(), true);
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'setting_changed', {
        setting: 'diagnostics',
        value: 'granted',
      });
      expect(logScreenView).toHaveBeenCalledWith(expect.anything(), { screen_name: 'home', screen_class: 'home' });
      const order = (m: unknown) => jest.mocked(m as jest.Mock).mock.invocationCallOrder[0];
      expect(order(setAnalyticsCollectionEnabled)).toBeLessThan(order(logEvent));
      expect(order(logEvent)).toBeLessThan(order(logScreenView));
    },
  );

  it('logs nothing on a cold start that was already granted, on an unchanged grant, or when not granted', async () => {
    updateSettings({ diagnosticsConsent: 'granted' });
    await applyConsentAndTrack('granted', null, () => 'home');
    await applyConsentAndTrack('granted', 'granted', () => 'home');
    updateSettings({ diagnosticsConsent: 'denied' });
    await applyConsentAndTrack('denied', 'granted', () => 'home');
    expect(logEvent).not.toHaveBeenCalled();
    expect(logScreenView).not.toHaveBeenCalled();
  });

  it('skips the screen view when the current route is unknown', async () => {
    updateSettings({ diagnosticsConsent: 'granted' });
    await applyConsentAndTrack('granted', 'unknown', () => null);
    expect(logEvent).toHaveBeenCalledTimes(1);
    expect(logScreenView).not.toHaveBeenCalled();
  });
});

describe('consent toggled quickly (Settings switch on, then off)', () => {
  it('serializes applies and never leaves collection on under denied', async () => {
    let finishDelete: () => void = () => undefined;
    jest.mocked(deleteUnsentReports).mockImplementationOnce(
      () => new Promise<void>((resolve) => (finishDelete = resolve)),
    );
    updateSettings({ diagnosticsConsent: 'granted' });
    const grant = applyConsentAndTrack('granted', 'denied', () => 'settings');
    await Promise.resolve();
    updateSettings({ diagnosticsConsent: 'denied' });
    const deny = applyConsentAndTrack('denied', 'granted', () => 'settings');
    await new Promise((r) => setImmediate(r));
    finishDelete();
    await Promise.all([grant, deny]);

    expect(setCrashlyticsCollectionEnabled).not.toHaveBeenCalledWith(expect.anything(), true);
    expect(jest.mocked(setCrashlyticsCollectionEnabled).mock.calls.at(-1)?.[1]).toBe(false);
    expect(jest.mocked(setAnalyticsCollectionEnabled).mock.calls.at(-1)?.[1]).toBe(false);
    expect(logEvent).not.toHaveBeenCalled();
    expect(logScreenView).not.toHaveBeenCalled();
    expect(loggedEvents()).toEqual([]);
  });
});

describe('crashForSmokeTest', () => {
  it('crashes natively only with consent', () => {
    updateSettings({ diagnosticsConsent: 'denied' });
    crashForSmokeTest();
    expect(crash).not.toHaveBeenCalled();
    updateSettings({ diagnosticsConsent: 'granted' });
    crashForSmokeTest();
    expect(crash).toHaveBeenCalledTimes(1);
  });
});
