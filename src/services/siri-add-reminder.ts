import type { AlarmAuthorization } from '@modules/alarm-kit';

import { parseQuickAdd } from '@/domain/quick-parse';
import { buildRule } from '@/domain/repeat-rule';
import type { AlertMode, Schedule, SnoozeMinutes } from '@/domain/types';
import type { Language } from '@/i18n';

import type { NotificationPermission } from './notification-permissions';
import type { ReminderService } from './reminder-service';

export type SiriAddDeps = {
  /** The moment the text was said: what "tomorrow" and "in 5 minutes" are read against. */
  now: () => number;
  /** The real time now: a one-off already past it is never saved. */
  clock: () => number;
  lang: Language;
  uses24h: boolean;
  notificationPermission: () => Promise<NotificationPermission>;
  alarmAuthorization: () => AlarmAuthorization;
  /** The mode the New reminder sheet would start with (last used, else the default). */
  preferredAlertMode: () => AlertMode;
  snoozeMinutes: () => SnoozeMinutes;
  create: ReminderService['create'];
};

export type SiriAddResult = { outcome: 'saved'; title: string; at: number } | { outcome: 'needsSheet' };

const NEEDS_SHEET: SiriAddResult = { outcome: 'needsSheet' };

/**
 * What Siri's "Add reminder" does with the spoken text once the app is open. It saves at once when the quick-add
 * parser understood a time in the future and left a title, and nothing needs asking first; otherwise the caller opens
 * the New reminder sheet filled in with the text (which asks for permissions as it always does).
 */
export const addReminderFromText = async (text: string, deps: SiriAddDeps): Promise<SiriAddResult> => {
  const now = deps.now();
  const parsed = parseQuickAdd(text.trim(), { now, lang: deps.lang, uses24h: deps.uses24h });
  if (parsed === null || parsed.title.trim() === '') return NEEDS_SHEET;
  if (!parsed.repeat && parsed.at <= Math.max(now, deps.clock())) return NEEDS_SHEET;
  if ((await deps.notificationPermission()) === 'undetermined') return NEEDS_SHEET;

  let alertMode = deps.preferredAlertMode();
  if (alertMode !== 'notification') {
    const alarms = deps.alarmAuthorization();
    if (alarms === 'notDetermined') return NEEDS_SHEET;
    if (alarms !== 'authorized') alertMode = 'notification';
  }

  const schedule: Schedule = parsed.repeat
    ? { type: 'repeat', rule: buildRule(parsed.repeat, parsed.at, parsed.date.day), startsAt: parsed.at }
    : { type: 'once', dueAt: parsed.at };
  const result = await deps.create({
    title: parsed.title.trim(),
    note: null,
    alertMode,
    schedule,
    snoozeMinutes: deps.snoozeMinutes(),
  });
  return result.ok ? { outcome: 'saved', title: parsed.title.trim(), at: parsed.at } : NEEDS_SHEET;
};
