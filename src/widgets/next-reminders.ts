// Registers the widget's layout with the widget extension. Also the widget's `initialLayout` in app.json: at build
// time this file is bundled on its own (relative imports only) to give the widget its first render.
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
