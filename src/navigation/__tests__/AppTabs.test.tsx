import { render, waitFor } from '@testing-library/react-native';

import { initI18n } from '@/i18n';
import { AppTabs } from '@/navigation/AppTabs';
import { getColors, ThemeProvider } from '@/theme';

const mockTabsProps = jest.fn();
jest.mock('expo-router/native-tabs', () => {
  const NativeTabs = (props: Record<string, unknown>) => {
    mockTabsProps(props);
    return null;
  };
  const Trigger = () => null;
  const Icon = () => null;
  Icon.displayName = 'Icon';
  const Label = () => null;
  Label.displayName = 'Label';
  Trigger.Icon = Icon;
  Trigger.Label = Label;
  NativeTabs.Trigger = Trigger;
  return { NativeTabs };
});

describe('AppTabs', () => {
  beforeAll(() => initI18n('en'));

  it.each(['light', 'dark'] as const)('uses the soft tint for the selected-tab pill in %s mode', async (scheme) => {
    mockTabsProps.mockClear();
    render(
      <ThemeProvider preference={scheme}>
        <AppTabs />
      </ThemeProvider>,
    );
    const colors = getColors(scheme, { platform: 'ios', highContrast: false });
    await waitFor(() =>
      expect(mockTabsProps).toHaveBeenLastCalledWith(
        expect.objectContaining({ tintColor: colors.tint, indicatorColor: colors.chipNotificationBg }),
      ),
    );
  });
});
