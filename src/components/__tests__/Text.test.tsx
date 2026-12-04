import { render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme';

import { Text } from '../Text';

describe('Text', () => {
  const wrap = (node: React.ReactNode) => <ThemeProvider preference="light">{node}</ThemeProvider>;

  it('caps growth by variant: a large title stops at 1.4×', async () => {
    await render(wrap(<Text variant="largeTitle">Today</Text>));
    expect(screen.getByText('Today').props.maxFontSizeMultiplier).toBe(1.4);
  });

  it('lets body text grow to 2×', async () => {
    await render(wrap(<Text>Pick up package</Text>));
    expect(screen.getByText('Pick up package').props.maxFontSizeMultiplier).toBe(2);
  });

  it("uses the caller's cap when one is given", async () => {
    await render(
      wrap(
        <Text variant="largeTitle" maxFontSizeMultiplier={1.2}>
          Today
        </Text>,
      ),
    );
    expect(screen.getByText('Today').props.maxFontSizeMultiplier).toBe(1.2);
  });
});
