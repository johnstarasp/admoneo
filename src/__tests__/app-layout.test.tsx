import { act, renderRouter } from 'expo-router/testing-library';

import { updateSettings } from '@/data/settings';

import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';

import RootLayout from '@/app/_layout';
import Home from '@/app/index';

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(() => Promise.resolve(true)),
  hideAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/theme/useAppFonts', () => ({ useAppFonts: () => true }));
const mockServices = { service: { loadHomeItems: () => Promise.resolve([]) }, scheduler: {} };
jest.mock('@/services/app-services', () => {
  const { Fragment, useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    AppServicesProvider: ({ children, onReady }: { children: React.ReactNode; onReady?: () => void }) => {
      useEffect(() => onReady?.(), [onReady]);
      return <Fragment>{children}</Fragment>;
    },
    // Stable identity, like the real provider's memoized services.
    useServices: () => mockServices,
  };
});

const stub = () => null;
const routes = {
  _layout: RootLayout,
  index: Home,
  history: stub,
  settings: stub,
  'reminder/new': stub,
  'reminder/[id]/index': stub,
  'reminder/[id]/edit': stub,
};

describe('RootLayout', () => {
  beforeAll(() => initI18n('en'));

  it('renders the Home title from i18n', async () => {
    const { findAllByText } = await renderRouter(routes, { initialUrl: '/' });
    expect((await findAllByText(en.home.title)).length).toBeGreaterThan(0);
  });

  it('hides the splash once services are ready', async () => {
    const SplashScreen = jest.requireMock<{ hideAsync: jest.Mock }>('expo-splash-screen');
    const { findAllByText } = await renderRouter(routes, { initialUrl: '/' });
    await findAllByText(en.home.title);
    expect(SplashScreen.hideAsync).toHaveBeenCalled();
  });

  it('keeps diagnostics collection off on startup while consent is unknown', async () => {
    const { setCrashlyticsCollectionEnabled } = jest.requireMock<{ setCrashlyticsCollectionEnabled: jest.Mock }>(
      '@react-native-firebase/crashlytics',
    );
    const { setAnalyticsCollectionEnabled } = jest.requireMock<{ setAnalyticsCollectionEnabled: jest.Mock }>(
      '@react-native-firebase/analytics',
    );
    setCrashlyticsCollectionEnabled.mockClear();
    setAnalyticsCollectionEnabled.mockClear();
    const { findAllByText } = await renderRouter(routes, { initialUrl: '/' });
    await findAllByText(en.home.title);
    expect(setCrashlyticsCollectionEnabled).toHaveBeenCalledWith(expect.anything(), false);
    expect(setAnalyticsCollectionEnabled).toHaveBeenCalledWith(expect.anything(), false);
    expect(setCrashlyticsCollectionEnabled).not.toHaveBeenCalledWith(expect.anything(), true);
  });

  it('drops pre-consent reports, then enables collection, when consent is granted at runtime', async () => {
    const crashlytics = jest.requireMock<{ setCrashlyticsCollectionEnabled: jest.Mock; deleteUnsentReports: jest.Mock }>(
      '@react-native-firebase/crashlytics',
    );
    const { findAllByText } = await renderRouter(routes, { initialUrl: '/' });
    await findAllByText(en.home.title);
    crashlytics.setCrashlyticsCollectionEnabled.mockClear();
    crashlytics.deleteUnsentReports.mockClear();

    await act(async () => updateSettings({ diagnosticsConsent: 'granted' }));

    expect(crashlytics.deleteUnsentReports).toHaveBeenCalledTimes(1);
    expect(crashlytics.setCrashlyticsCollectionEnabled).toHaveBeenCalledWith(expect.anything(), true);
    expect(crashlytics.deleteUnsentReports.mock.invocationCallOrder[0]).toBeLessThan(
      crashlytics.setCrashlyticsCollectionEnabled.mock.invocationCallOrder[0],
    );
    await act(async () => updateSettings({ diagnosticsConsent: 'unknown' }));
  });
});
