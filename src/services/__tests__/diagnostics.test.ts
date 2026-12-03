import { setAnalyticsCollectionEnabled } from '@react-native-firebase/analytics';
import { deleteUnsentReports, setCrashlyticsCollectionEnabled } from '@react-native-firebase/crashlytics';

import { applyDiagnosticsConsent } from '../diagnostics';

beforeEach(() => jest.clearAllMocks());

describe('applyDiagnosticsConsent', () => {
  it('enables Crashlytics and Analytics collection when granted', async () => {
    await applyDiagnosticsConsent('granted');
    expect(setCrashlyticsCollectionEnabled).toHaveBeenCalledWith(expect.anything(), true);
    expect(setAnalyticsCollectionEnabled).toHaveBeenCalledWith(expect.anything(), true);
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
