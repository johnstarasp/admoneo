import type { ComponentType } from 'react';

import RootLayout from '@/app/_layout';
import TabsLayout from '@/app/(tabs)/_layout';
import HistoryLayout from '@/app/(tabs)/history/_layout';
import SettingsLayout from '@/app/(tabs)/settings/_layout';

const stub = () => null;

type Screens = Partial<Record<'home' | 'history' | 'settings' | 'newReminder' | 'reminder' | 'editReminder', ComponentType>>;

/** The app's real route tree (root stack, tabs, tab stacks) for renderRouter, with stub screens unless given. */
export const appRoutes = (screens: Screens = {}) => ({
  _layout: RootLayout,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': screens.home ?? stub,
  '(tabs)/history/_layout': HistoryLayout,
  '(tabs)/history/index': screens.history ?? stub,
  '(tabs)/settings/_layout': SettingsLayout,
  '(tabs)/settings/index': screens.settings ?? stub,
  'reminder/new': screens.newReminder ?? stub,
  'reminder/[id]/index': screens.reminder ?? stub,
  'reminder/[id]/edit': screens.editReminder ?? stub,
});
