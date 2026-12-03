import { Platform } from 'react-native';

import { setUpNotificationTask } from './notification-task';

// Side-effect module, imported first by the app entry (index.ts): a headless (killed-app) launch
// evaluates only the entry, never the Expo Router layouts, so the task must be defined here.
setUpNotificationTask(Platform.OS);
