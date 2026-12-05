import { router } from 'expo-router';
import { act, renderRouter } from 'expo-router/testing-library';

import { Platform } from 'react-native';

import RootLayout from '@/app/_layout';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));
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

type JsonNode = { type: string; props: Record<string, unknown>; children: (JsonNode | string)[] | null };
function find(tree: unknown, type: string): Record<string, unknown>[] {
  const found: Record<string, unknown>[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node == null || typeof node !== 'object') return;
    const n = node as JsonNode;
    if (n.type === type) found.push(n.props);
    n.children?.forEach(walk);
  };
  walk(tree);
  return found;
}

/** The Add sheet's allowed detents (the form sheet is the stack's only modal screen). */
const sheetDetents = (tree: unknown) =>
  find(tree, 'RNSModalScreen').find((p) => 'sheetAllowedDetents' in p)?.sheetAllowedDetents;

async function open(path: '/settings' | '/reminder/new', fontScale: number) {
  mockFontScale = fontScale;
  const screen = await renderRouter(routes, { initialUrl: '/' });
  await act(async () => router.push(path));
  return screen;
}

describe('stack and sheets with large text', () => {
  afterEach(() => {
    mockFontScale = 1;
  });

  it('keeps the iOS header title at 17 pt at the default text size', async () => {
    const screen = await open('/settings', 1);
    expect(find(screen.toJSON(), 'RNSScreenStackHeaderConfig').at(-1)).toMatchObject({ titleFontSize: 17 });
  });

  it('grows the iOS header title with the text, capped at 1.6×', async () => {
    const screen = await open('/settings', 3.1);
    expect(find(screen.toJSON(), 'RNSScreenStackHeaderConfig').at(-1)).toMatchObject({ titleFontSize: 27 });
  });

  describe('on Android', () => {
    beforeEach(() => jest.replaceProperty(Platform, 'OS', 'android'));
    afterEach(() => jest.restoreAllMocks());

    it('leaves the header title alone at the default size', async () => {
      const screen = await open('/settings', 1);
      expect(find(screen.toJSON(), 'RNSScreenStackHeaderConfig').at(-1)?.titleFontSize).toBeUndefined();
    });

    it('grows the header title with the text, given in sp', async () => {
      // 20 dp x min(2, 1.6) = 32 dp, passed as 16 sp because Android multiplies by the font scale itself.
      const screen = await open('/settings', 2);
      expect(find(screen.toJSON(), 'RNSScreenStackHeaderConfig').at(-1)).toMatchObject({ titleFontSize: 16 });
    });
  });

  it('opens the Add sheet at 3/4 (pull to full) at the default text size', async () => {
    const screen = await open('/reminder/new', 1);
    expect(sheetDetents(screen.toJSON())).toEqual([0.75, 1]);
  });

  it('opens the Add sheet at full height when the text is large', async () => {
    const screen = await open('/reminder/new', 2);
    expect(sheetDetents(screen.toJSON())).toEqual([1]);
  });
});
