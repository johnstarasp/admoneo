// Registers the widget's layout with the widget extension (stored in the App Group; until the app has run once the
// widget shows an empty background). Relative imports only, so it could also serve as app.json's `initialLayout`.
import { createWidget } from 'expo-widgets';

import { INITIAL_WIDGET_PROPS, NEXT_REMINDERS_WIDGET } from './constants';
import { NextRemindersWidget } from './NextRemindersWidget';
import type { NextRemindersProps } from './types';

const nextRemindersWidget = createWidget<NextRemindersProps>(
  NEXT_REMINDERS_WIDGET,
  NextRemindersWidget,
  INITIAL_WIDGET_PROPS,
);

export default nextRemindersWidget;
