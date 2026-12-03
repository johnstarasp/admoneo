import { setAnalyticsCollectionEnabled } from '@react-native-firebase/analytics';
import { setCrashlyticsCollectionEnabled } from '@react-native-firebase/crashlytics';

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
});
