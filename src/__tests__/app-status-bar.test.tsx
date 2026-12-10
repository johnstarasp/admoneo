import { act, renderRouter, waitFor } from 'expo-router/testing-library';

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

function headerStyles(tree: unknown): unknown[] {
  const found: unknown[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node == null || typeof node !== 'object') return;
    const n = node as JsonNode;
    if (n.type === 'RNSScreenStackHeaderConfig') found.push(n.props.userInterfaceStyle);
    n.children?.forEach(walk);
  };
  walk(tree);
  return found;
}

// Left to the navigation theme the iOS header is always light, and UIKit then kept an already-mounted search bar's
// placeholder and magnifier dark on the dark field after switching the app to Dark with the system in Light.
describe('native header appearance follows the app theme (iOS search bar placeholder and magnifier)', () => {
  it.each(['light', 'dark'] as const)('app theme %s: every header uses the %s interface style', async (theme) => {
    updateSettings({ theme });
    const screen = await renderRouter(routes, { initialUrl: '/' });
    const styles = headerStyles(screen.toJSON());
    expect(styles.length).toBeGreaterThan(0);
    expect(styles.every((s) => s === theme)).toBe(true);
  });

  it('switches the mounted headers when the app theme changes', async () => {
    updateSettings({ theme: 'light' });
    const screen = await renderRouter(routes, { initialUrl: '/' });
    act(() => updateSettings({ theme: 'dark' }));
    await waitFor(() => expect(headerStyles(screen.toJSON()).every((s) => s === 'dark')).toBe(true));
  });
});
