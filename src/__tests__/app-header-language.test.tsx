import { router } from 'expo-router';
import { act, renderRouter } from 'expo-router/testing-library';

import RootLayout from '@/app/_layout';
import { updateSettings } from '@/data/settings';
import { initI18n } from '@/i18n';
import el from '@/i18n/locales/el.json';
import en from '@/i18n/locales/en.json';

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(() => Promise.resolve(true)),
  hideAsync: jest.fn(() => Promise.resolve()),
  setOptions: jest.fn(),
}));
jest.mock('@/theme/useAppFonts', () => ({ useAppFonts: () => true }));
jest.mock('@/services/app-services', () => {
  const { Fragment } = jest.requireActual<typeof import('react')>('react');
  return {
    AppServicesProvider: ({ children }: { children: React.ReactNode }) => <Fragment>{children}</Fragment>,
    useServices: () => ({}),
  };
});

const stub = () => null;
const routes = {
  _layout: RootLayout,
  index: stub,
  history: stub,
  settings: stub,
  'reminder/new': stub,
  'reminder/[id]/index': stub,
  'reminder/[id]/edit': stub,
};

type HeaderProps = { title?: string; backTitle?: string; hidden?: boolean };
type JsonNode = { type: string; props: Record<string, unknown>; children: (JsonNode | string)[] | null };

/** Props of every native header config (RNSScreenStackHeaderConfig) in the stack, bottom screen first. */
function headers(tree: unknown): HeaderProps[] {
  const found: HeaderProps[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node == null || typeof node !== 'object') return;
    const n = node as JsonNode;
    if (n.type === 'RNSScreenStackHeaderConfig') found.push(n.props as HeaderProps);
    n.children?.forEach(walk);
  };
  walk(tree);
  return found;
}

/**
 * iOS only re-applies a header config to the visible screen, so a hidden screen's title (Home's, under
 * Settings) stays in the old language. Each pushed screen therefore passes its back title explicitly; it is
 * applied with the visible screen's header and follows the language at once.
 */
describe('stack headers follow the language', () => {
  beforeEach(async () => {
    initI18n('en');
    await act(async () => updateSettings({ language: 'en' }));
  });
  afterAll(async () => {
    await act(async () => updateSettings({ language: 'system' }));
  });

  it('updates the Settings title and its back title when switching EN -> EL', async () => {
    const screen = await renderRouter(routes, { initialUrl: '/' });
    await act(async () => router.push('/settings'));

    expect(headers(screen.toJSON()).at(-1)).toMatchObject({ title: en.screens.settings, backTitle: en.home.title });

    await act(async () => updateSettings({ language: 'el' }));

    const [home, settings] = headers(screen.toJSON());
    expect(home).toMatchObject({ title: el.home.title, hidden: true });
    expect(settings).toMatchObject({ title: el.screens.settings, backTitle: el.home.title });
  });

  it('back titles name the screen below for history, reminder detail and nested pushes', async () => {
    const screen = await renderRouter(routes, { initialUrl: '/' });
    await act(async () => router.push('/history'));
    await act(async () => router.push('/reminder/r1'));
    await act(async () => updateSettings({ language: 'el' }));

    const [home, history, detail] = headers(screen.toJSON());
    expect(home).toMatchObject({ title: el.home.title });
    expect(history).toMatchObject({ title: el.screens.history, backTitle: el.home.title });
    expect(detail).toMatchObject({ title: el.screens.reminder, backTitle: el.screens.history });

    await act(async () => updateSettings({ language: 'en' }));
    const [, historyEn, detailEn] = headers(screen.toJSON());
    expect(historyEn).toMatchObject({ title: en.screens.history, backTitle: en.home.title });
    expect(detailEn).toMatchObject({ title: en.screens.reminder, backTitle: en.screens.history });
  });

  it('localizes the sheet titles too', async () => {
    const screen = await renderRouter(routes, { initialUrl: '/' });
    await act(async () => router.push('/reminder/new'));
    await act(async () => updateSettings({ language: 'el' }));
    expect(headers(screen.toJSON()).at(-1)).toMatchObject({ title: el.screens.newReminder });
  });
});
