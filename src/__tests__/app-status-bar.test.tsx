import { renderRouter } from 'expo-router/testing-library';

import { updateSettings } from '@/data/settings';
import { appRoutes } from '@test/support/app-routes';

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

type JsonNode = { type: string; props: Record<string, unknown>; children: (JsonNode | string)[] | null };
function screens(tree: unknown): Record<string, unknown>[] {
  const found: Record<string, unknown>[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node == null || typeof node !== 'object') return;
    const n = node as JsonNode;
    if (n.type === 'RNSScreen' || n.type === 'RNSModalScreen') found.push(n.props);
    n.children?.forEach(walk);
  };
  walk(tree);
  return found;
}

describe('stack status bar style follows the app theme', () => {
  it.each([
    ['light', 'dark'],
    ['dark', 'light'],
  ] as const)('app theme %s: screens use %s status bar content', async (theme, expected) => {
    updateSettings({ theme });
    const screen = await renderRouter(routes, { initialUrl: '/' });
    const styles = screens(screen.toJSON()).map((p) => p.statusBarStyle);
    expect(styles.length).toBeGreaterThan(0);
    expect(styles.every((s) => s === expected)).toBe(true);
  });
});
