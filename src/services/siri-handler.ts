import * as AlarmKit from '@modules/alarm-kit';
import { getCalendars } from 'expo-localization';
import { router } from 'expo-router';
import i18next from 'i18next';

import { getSettings } from '@/data/settings';

import { analytics } from './analytics';
import { REPEAT_KIND_PARAM } from './analytics-constants';
import { getNotificationPermission } from './notification-permissions';
import type { ReminderService } from './reminder-service';
import { addReminderFromText } from './siri-add-reminder';
import { applySiriRequests, type SiriRoute } from './siri-requests';
import { showSiriSaved } from './siri-saved';

/** Moves the screen for a Siri request (Expo Router). */
export const routeSiri = (r: SiriRoute): void => {
  switch (r.to) {
    case 'home':
      router.navigate('/');
      showSiriSaved(r.saved);
      return;
    case 'newReminder':
      router.push(r.text === '' ? '/reminder/new' : { pathname: '/reminder/new', params: { text: r.text } });
      return;
    case 'newNote':
      router.push('/note/new');
      return;
    case 'notes':
      router.navigate('/notes');
  }
};

/** Handles pending Siri requests with the app's service, language, clock and settings. Never throws. */
export const handleSiriRequests = (service: Pick<ReminderService, 'create'>): Promise<void> =>
  applySiriRequests({
    route: routeSiri,
    addReminder: async (text) => {
      const settings = getSettings();
      return await addReminderFromText(text, {
        now: Date.now,
        lang: i18next.language === 'el' ? 'el' : 'en',
        uses24h: getCalendars()[0]?.uses24hourClock ?? true,
        notificationPermission: getNotificationPermission,
        alarmAuthorization: () => (AlarmKit.isSupported() ? AlarmKit.getAuthorization() : 'unsupported'),
        preferredAlertMode: () => settings.lastAlertMode ?? settings.defaultAlertMode,
        snoozeMinutes: () => settings.defaultSnoozeMinutes,
        create: async (draft) => {
          const created = await service.create(draft);
          if (created.ok) {
            analytics.event('reminder_created', {
              alert_mode: draft.alertMode,
              repeat_kind: draft.schedule.type === 'repeat' ? REPEAT_KIND_PARAM[draft.schedule.rule.kind] : 'none',
              time_source: 'siri',
              has_note: 0,
            });
          }
          return created;
        },
      });
    },
  });
