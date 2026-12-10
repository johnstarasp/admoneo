// Registers the Lock Screen countdown's layout with the widget extension.
import { createLiveActivity } from 'expo-widgets';

import { COUNTDOWN_ACTIVITY } from './constants';
import { ReminderCountdownActivity } from './ReminderCountdownActivity';
import type { CountdownProps } from './types';

const reminderCountdown = createLiveActivity<CountdownProps>(COUNTDOWN_ACTIVITY, ReminderCountdownActivity);

export default reminderCountdown;
