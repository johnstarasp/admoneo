import * as AlarmKit from '@modules/alarm-kit';
import type { AlarmColors, AlarmSyncOptions, NativeAlarm } from '@modules/alarm-kit';
import i18next, { t } from 'i18next';
import { Platform } from 'react-native';

import { getSettings } from '@/data/settings';
import type { PlannedAlert } from '@/domain/alert-plan';
import { intlLocale } from '@/i18n/format';
import { getColors, type Scheme } from '@/theme';

import { telemetry } from './telemetry';

/** Native alarm side of the alert layer (iOS 26+ AlarmKit, Android 8+). Never throws: failures are reported. */
export interface AlarmScheduler {
  /**
   * Makes the scheduled alarms equal the alarm/both alerts of `alarmAlerts` (matched by occurrence
   * id). Returns the future alerts AlarmKit failed to schedule, to be sent as notifications instead.
   */
  apply(alarmAlerts: PlannedAlert[]): Promise<PlannedAlert[]>;
  /** Silences and cancels these occurrences' alarms, including one ringing now. */
  stop(occurrenceIds: string[]): Promise<void>;
}

/** The Android alarm screen's colours from the app's theme tokens for `scheme`. */
function alarmColors(scheme: Scheme): AlarmColors {
  const c = getColors(scheme, { platform: 'android', highContrast: false });
  return { background: c.background, onBackground: c.text, tint: c.tint, onTint: c.onTint };
}

/**
 * Android-only fields: the full-screen alarm shows the note, "snoozed N×" and the app's colours,
 * all in the current language. `colors` is the app's light set, `colorsDark` the dark one (used in
 * system night mode); a forced app theme sends that scheme for both. Native fills `%d`.
 * `locale` is the app's language (as in `formatTime`), so the screen's clock reads like the app's
 * times rather than the system's; 12/24 h comes from the same system setting the app reads.
 */
function androidExtras(a: PlannedAlert): Pick<NativeAlarm, 'note' | 'snoozeCount' | 'colors' | 'colorsDark' | 'locale'> & {
  labels: Pick<NativeAlarm['labels'], 'reminder' | 'done' | 'snoozeFor' | 'snoozedCount'>;
} {
  const theme = getSettings().theme;
  const light = alarmColors(theme === 'dark' ? 'dark' : 'light');
  const dark = alarmColors(theme === 'light' ? 'light' : 'dark');
  return {
    note: a.body,
    snoozeCount: a.snoozeCount,
    colors: light,
    colorsDark: dark,
    locale: intlLocale(i18next.language === 'el' ? 'el' : 'en'),
    labels: {
      reminder: t('alarm.reminder'),
      done: t('alarm.done'),
      snoozeFor: t('alarm.snoozeFor', { minutes: '%d' }),
      snoozedCount: t('alarm.snoozedCount', { count: '%d' }),
    },
  };
}

/** Android: the alarm notification channel's name and description in the current language. */
function channelStrings(): AlarmSyncOptions {
  return { channelName: t('alarm.channelName'), channelDescription: t('alarm.channelDescription') };
}

function toNativeAlarm(a: PlannedAlert & { mode: 'alarm' | 'both' }): NativeAlarm {
  const base: NativeAlarm = {
    occurrenceId: a.id,
    reminderId: a.reminderId,
    fireAt: a.fireAt,
    title: a.title,
    mode: a.mode,
    snoozeMinutes: a.snoozeMinutes,
    // Labels in the current language; native shows them verbatim (no English in Swift/Kotlin).
    labels: {
      stop: t('alarm.stop'),
      snooze: t('alarm.snooze'),
      bothDone: t('notification.done'),
      bothSnooze: t('notification.snooze'),
    },
  };
  if (Platform.OS !== 'android') return base; // iOS AlarmKit has no use for them
  const extras = androidExtras(a);
  return { ...base, ...extras, labels: { ...base.labels, ...extras.labels } };
}

const isAlarm = (a: PlannedAlert): a is PlannedAlert & { mode: 'alarm' | 'both' } => a.mode !== 'notification';

/** What is scheduled natively; null when it cannot be read. */
async function scheduledIds(): Promise<Set<string> | null> {
  try {
    return new Set(await AlarmKit.scheduledOccurrenceIds());
  } catch (e) {
    telemetry.captureException(e, { op: 'alarm.list' });
    return null;
  }
}

export function createAlarmScheduler(clock: () => number = Date.now): AlarmScheduler {
  return {
    async apply(alarmAlerts) {
      const wanted = alarmAlerts.filter(isAlarm);
      try {
        const alarms = wanted.map(toNativeAlarm);
        if (Platform.OS === 'android') await AlarmKit.sync(alarms, channelStrings());
        else await AlarmKit.sync(alarms);
        return [];
      } catch (e) {
        // Native sync tries every alarm and rejects if any failed: find which ones are missing.
        telemetry.captureException(e, { op: 'alarm.sync' });
      }
      const scheduled = await scheduledIds();
      // Only future ones: a just-due alarm native skipped on purpose (the user already pressed
      // Stop/Snooze) must not come back as a notification.
      const now = clock();
      return wanted.filter((a) => a.fireAt > now && !scheduled?.has(a.id));
    },
    async stop(occurrenceIds) {
      if (occurrenceIds.length === 0) return;
      try {
        await AlarmKit.stop(occurrenceIds);
      } catch (e) {
        telemetry.captureException(e, { op: 'alarm.stop' });
      }
    },
  };
}
