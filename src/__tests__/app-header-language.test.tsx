import { router } from 'expo-router';
import { act, renderRouter } from 'expo-router/testing-library';

import { appRoutes } from '@test/support/app-routes';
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

const routes = appRoutes();

type HeaderProps = { title?: string; backTitle?: string; hidden?: boolean };
type JsonNode = { type: string; props: Record<string, unknown>; children: (JsonNode | string)[] | null };

/** Props of every native header config (RNSScreenStackHeaderConfig) in the stack, bottom screen first. */
/** The header config showing `title` (fails the test when none does). */
function titled(tree: unknown, title: string): HeaderProps {
  const found = headers(tree).find((h) => h.title === title);
  if (!found) throw new Error(`no header titled ${title}: ${JSON.stringify(headers(tree).map((h) => h.title))}`);
  return found;
}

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

  it('the Settings tab header follows a language change, with no back button', async () => {
    const screen = await renderRouter(routes, { initialUrl: '/settings' });
    expect(titled(screen.toJSON(), en.screens.settings)).toMatchObject({ backTitle: undefined });

    await act(async () => updateSettings({ language: 'el' }));

    expect(titled(screen.toJSON(), el.screens.settings)).toMatchObject({ backTitle: undefined });
  });

  it('a reminder opened from the History tab backs to History, in the current language', async () => {
    const screen = await renderRouter(routes, { initialUrl: '/history' });
    await act(async () => router.push('/reminder/r1'));
    await act(async () => updateSettings({ language: 'el' }));
    expect(titled(screen.toJSON(), el.screens.reminder)).toMatchObject({ backTitle: el.screens.history });

    await act(async () => updateSettings({ language: 'en' }));
    expect(titled(screen.toJSON(), en.screens.reminder)).toMatchObject({ backTitle: en.screens.history });
  });

  it('a reminder opened from Home backs to the Home title', async () => {
    const screen = await renderRouter(routes, { initialUrl: '/' });
    await act(async () => router.push('/reminder/r1'));
    expect(titled(screen.toJSON(), en.screens.reminder)).toMatchObject({ backTitle: en.home.title });
  });

  it('localizes the sheet titles too', async () => {
    const screen = await renderRouter(routes, { initialUrl: '/' });
    await act(async () => router.push('/reminder/new'));
    await act(async () => updateSettings({ language: 'el' }));
    expect(headers(screen.toJSON()).at(-1)).toMatchObject({ title: el.screens.newReminder });
  });
});
