import { renderRouter } from 'expo-router/testing-library';

import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';

import RootLayout from '../_layout';
import Home from '../index';

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(() => Promise.resolve(true)),
  hideAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/theme/useAppFonts', () => ({ useAppFonts: () => true }));
jest.mock('@/services/app-services', () => {
  const { Fragment, useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    AppServicesProvider: ({ children, onReady }: { children: React.ReactNode; onReady?: () => void }) => {
      useEffect(() => onReady?.(), [onReady]);
      return <Fragment>{children}</Fragment>;
    },
    useServices: () => ({ service: {}, scheduler: { isAlarmSupported: () => true } }),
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

  it('renders the Home placeholder title from i18n', async () => {
    const { findAllByText } = await renderRouter(routes, { initialUrl: '/' });
    expect((await findAllByText(en.home.title)).length).toBeGreaterThan(0);
  });

  it('hides the splash once services are ready', async () => {
    const SplashScreen = jest.requireMock<{ hideAsync: jest.Mock }>('expo-splash-screen');
    const { findAllByText } = await renderRouter(routes, { initialUrl: '/' });
    await findAllByText(en.home.title);
    expect(SplashScreen.hideAsync).toHaveBeenCalled();
  });
});
