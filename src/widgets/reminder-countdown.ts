// Registers the Lock Screen countdown's layout with the widget extension. A function, not a module-level call: a
// native failure here must stay a caught error, never a module-load crash.
import { createLiveActivity } from 'expo-widgets';

import { COUNTDOWN_ACTIVITY } from './constants';
import { ReminderCountdownActivity } from './ReminderCountdownActivity';
import type { CountdownProps } from './types';

export const registerReminderCountdown = () =>
  createLiveActivity<CountdownProps>(COUNTDOWN_ACTIVITY, ReminderCountdownActivity);
