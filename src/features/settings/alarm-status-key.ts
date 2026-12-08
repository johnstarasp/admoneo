import { Platform } from 'react-native';

import type { AlarmStatus } from './use-settings-view-model';

/** The translation key for the Alarms row's status ("On", "Not asked", "Not available"). */
export const alarmStatusKey = (status: Exclude<AlarmStatus, 'off'>): string => {
  switch (status) {
    case 'on':
      return 'settings.alarmsOn';
    case 'notAsked':
      return 'settings.alarmsNotAsked';
    case 'unavailable':
      return Platform.OS === 'ios' ? 'settings.alarmsUnavailableIos' : 'settings.alarmsUnavailable';
  }
};
