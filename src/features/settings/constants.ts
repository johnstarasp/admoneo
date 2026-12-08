import type { NotificationPermission } from '@/services/notification-permissions';

export const THEMES = [
  ['system', 'settings.themeSystem'],
  ['light', 'settings.themeLight'],
  ['dark', 'settings.themeDark'],
] as const;

export const LANGUAGES = [
  ['system', 'settings.languageSystem'],
  ['en', 'settings.languageEn'],
  ['el', 'settings.languageEl'],
] as const;

export const NOTIFICATION_STATUS_KEY: Record<NotificationPermission, string> = {
  granted: 'settings.notificationsOn',
  denied: 'settings.notificationsOff',
  undetermined: 'settings.notificationsNotAsked',
};
