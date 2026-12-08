import { act, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { initI18n, setLanguage } from '@/i18n';
import el from '@/i18n/locales/el.json';
import en from '@/i18n/locales/en.json';
import { TabStack } from '@/navigation/TabStack';
import { ThemeProvider } from '@/theme';

const Layout = () => (
  <ThemeProvider preference="light">
    <TabStack titleKey="screens.settings" />
  </ThemeProvider>
);

type JsonNode = { type: string; props: Record<string, unknown>; children: (JsonNode | string)[] | null };

/** The title the native header shows (RNSScreenStackHeaderConfig holds it as a prop, not as text). */
const headerTitle = (): unknown => {
  let title: unknown;
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node == null || typeof node !== 'object') return;
    const n = node as JsonNode;
    if (n.type === 'RNSScreenStackHeaderConfig') title = n.props.title;
    n.children?.forEach(walk);
  };
  walk(screen.toJSON());
  return title;
};

describe('TabStack', () => {
  beforeAll(() => initI18n('en'));

  it('shows its title in the header and follows a language change', async () => {
    await renderRouter({ _layout: Layout, index: () => <Text>body</Text> }, { initialUrl: '/' });
    await screen.findByText('body');
    expect(headerTitle()).toBe(en.screens.settings);
    act(() => setLanguage('el'));
    await waitFor(() => expect(headerTitle()).toBe(el.screens.settings));
    act(() => setLanguage('en'));
  });
});
