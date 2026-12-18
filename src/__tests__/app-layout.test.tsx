import { act, fireEvent, renderRouter, waitFor } from 'expo-router/testing-library';

import { LAUNCH_TIMING } from '@/components/launch/constants';
import { updateSettings } from '@/data/settings';

import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';

import { analytics } from '@/services/analytics';
import Home from '@/app/(tabs)/index';
import { appRoutes } from '@test/support/app-routes';
import el from '@/i18n/locales/el.json';

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(() => Promise.resolve(true)),
  hideAsync: jest.fn(() => Promise.resolve()),
  setOptions: jest.fn(),
}));
jest.mock('@/theme/useAppFonts', () => ({ useAppFonts: () => true }));
const mockServices = {
  service: { loadHomeItems: () => Promise.resolve([]), countCreated: () => Promise.resolve(0) },
  scheduler: {},
  auth: { current: () => null, subscribe: () => () => undefined },
};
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

const routes = appRoutes({ home: Home });

type JsonNode = { type: string; props: Record<string, unknown>; children: (JsonNode | string)[] | null };

/** The labels of the native tabs, in order (each native tab screen holds its label as `title`). */
function tabTitles(tree: unknown): unknown[] {
  const found: unknown[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node == null || typeof node !== 'object') return;
    const n = node as JsonNode;
    if (/^RNSTabsScreen/.test(n.type)) found.push(n.props.title);
    n.children?.forEach(walk);
  };
  walk(tree);
  return found;
}

describe('RootLayout', () => {
  beforeAll(() => initI18n('en'));

  // First: the launch animation plays once per cold start (module state), so later renders skip it.
  it('shows the launch animation over Home after the splash hides, then removes it', async () => {
    const { findAllByText, queryByTestId } = await renderRouter(routes, { initialUrl: '/' });
    await findAllByText(en.home.title);
    expect(queryByTestId('launch-animation', { includeHiddenElements: true })).not.toBeNull();
    await waitFor(() => expect(queryByTestId('launch-animation', { includeHiddenElements: true })).toBeNull(), {
      timeout: LAUNCH_TIMING.total + 1000,
    });
    expect((await findAllByText(en.home.title)).length).toBeGreaterThan(0);
  }, 15000);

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

  it('tracks the first screen once, by route template', async () => {
    (analytics.screen as jest.Mock).mockClear();
    const { findAllByText } = await renderRouter(routes, { initialUrl: '/' });
    await findAllByText(en.home.title);
    expect((analytics.screen as jest.Mock).mock.calls).toEqual([['home']]);
  });

  it('Yes on the Home consent card enables analytics collection, No turns it off', async () => {
    const { setAnalyticsCollectionEnabled } = jest.requireMock<{ setAnalyticsCollectionEnabled: jest.Mock }>(
      '@react-native-firebase/analytics',
    );
    const { findByRole } = await renderRouter(routes, { initialUrl: '/' });
    setAnalyticsCollectionEnabled.mockClear();
    const { logEvent, logScreenView } = jest.requireMock<{ logEvent: jest.Mock; logScreenView: jest.Mock }>(
      '@react-native-firebase/analytics',
    );
    logEvent.mockClear();
    logScreenView.mockClear();
    await act(async () => fireEvent.press(await findByRole('button', { name: en.consent.yes })));
    expect(setAnalyticsCollectionEnabled).toHaveBeenLastCalledWith(expect.anything(), true);
    // The grant and the screen the user is on are logged once collection is on, in that order.
    expect(logEvent.mock.calls).toEqual([
      [expect.anything(), 'setting_changed', { setting: 'diagnostics', value: 'granted' }],
    ]);
    expect(logScreenView.mock.calls).toEqual([[expect.anything(), { screen_name: 'home', screen_class: 'home' }]]);
    const enabledAt = setAnalyticsCollectionEnabled.mock.invocationCallOrder.at(-1) ?? Infinity;
    expect(enabledAt).toBeLessThan(logEvent.mock.invocationCallOrder[0]);
    expect(logEvent.mock.invocationCallOrder[0]).toBeLessThan(logScreenView.mock.invocationCallOrder[0]);
    await act(async () => updateSettings({ diagnosticsConsent: 'denied' }));
    expect(setAnalyticsCollectionEnabled).toHaveBeenLastCalledWith(expect.anything(), false);
    await act(async () => updateSettings({ diagnosticsConsent: 'unknown' }));
  });
  it('shows the four tabs (Home, Notes, History, Settings) with translated labels and switches language in place', async () => {
    const r = await renderRouter(routes, { initialUrl: '/settings' });
    await waitFor(() =>
      expect(tabTitles(r.toJSON())).toEqual([en.tabs.home, en.tabs.notes, en.tabs.history, en.tabs.settings]),
    );
    await act(async () => updateSettings({ language: 'el' }));
    expect(tabTitles(r.toJSON())).toEqual([el.tabs.home, el.tabs.notes, el.tabs.history, el.tabs.settings]);
    expect(r).toHavePathname('/settings');
    await act(async () => updateSettings({ language: 'system' }));
  });

  it('tracks the Notes tab as notes', async () => {
    (analytics.screen as jest.Mock).mockClear();
    const r = await renderRouter(routes, { initialUrl: '/notes' });
    expect(r).toHavePathname('/notes');
    await waitFor(() => expect((analytics.screen as jest.Mock).mock.calls).toEqual([['notes']]));
  });

  it.each(['/', '/notes', '/history', '/settings'])('keeps the URL %s', async (url) => {
    const r = await renderRouter(routes, { initialUrl: url });
    expect(r).toHavePathname(url);
  });
});
