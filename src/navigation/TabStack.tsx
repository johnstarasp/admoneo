import { Stack } from 'expo-router';

import { useT } from '@/i18n';

import { useStackScreenOptions } from './use-stack-screen-options';

type TabStackProps = { titleKey: string };

/** A tab's own one-screen native stack, so the tab keeps the app's native header with a localized title. */
export const TabStack = ({ titleKey }: TabStackProps) => {
  const t = useT();
  const screenOptions = useStackScreenOptions();
  return <Stack screenOptions={(args) => ({ ...screenOptions(args), title: t(titleKey) })} />;
};
