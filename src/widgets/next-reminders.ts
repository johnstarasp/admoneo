// Registers the widget's layout with the widget extension (stored in the App Group; until the app has run once the
// widget uses the copy embedded at build time, see initial-layout.ts). A function, not a module-level call: a native
// failure here must stay a caught error, never a module-load crash.
import { createWidget } from 'expo-widgets';

import { INITIAL_WIDGET_PROPS, NEXT_REMINDERS_WIDGET } from './constants';
import { NextRemindersWidget } from './NextRemindersWidget';
import type { NextRemindersProps } from './types';

export const registerNextRemindersWidget = () =>
  createWidget<NextRemindersProps>(NEXT_REMINDERS_WIDGET, NextRemindersWidget, INITIAL_WIDGET_PROPS);
