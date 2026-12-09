import { NativeTabs } from 'expo-router/native-tabs';

import { useT } from '@/i18n';
import { useTheme } from '@/theme';

import { TABS } from './constants';

/** The app's native bottom tabs: Home, Notes, History and Settings, labelled in the current language. */
export const AppTabs = () => {
  const t = useT();
  const { colors } = useTheme();
  return (
    // indicatorColor: Android's pill behind the selected tab (default dark grey clashed with the light theme).
    <NativeTabs tintColor={colors.tint} backgroundColor={colors.background} indicatorColor={colors.chipNotificationBg}>
      {TABS.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name}>
          <NativeTabs.Trigger.Icon sf={tab.sf} md={tab.md} />
          <NativeTabs.Trigger.Label>{t(tab.labelKey)}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
};
