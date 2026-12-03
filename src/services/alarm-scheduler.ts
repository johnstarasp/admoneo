import * as AlarmKit from '@modules/alarm-kit';
import type { NativeAlarm } from '@modules/alarm-kit';
import { t } from 'i18next';

import type { PlannedAlert } from '@/domain/alert-plan';

import { telemetry } from './telemetry';

/** Native alarm side of the alert layer (iOS 26+ AlarmKit). Never throws: failures are reported. */
export interface AlarmScheduler {
  /**
   * Makes the scheduled alarms equal the alarm/both alerts of `alarmAlerts` (matched by occurrence
   * id). Returns the future alerts AlarmKit failed to schedule, to be sent as notifications instead.
   */
  apply(alarmAlerts: PlannedAlert[]): Promise<PlannedAlert[]>;
  /** Silences and cancels these occurrences' alarms, including one ringing now. */
  stop(occurrenceIds: string[]): Promise<void>;
}

function toNativeAlarm(a: PlannedAlert & { mode: 'alarm' | 'both' }): NativeAlarm {
  return {
    occurrenceId: a.id,
    reminderId: a.reminderId,
    fireAt: a.fireAt,
    title: a.title,
    mode: a.mode,
    snoozeMinutes: a.snoozeMinutes,
    // Labels in the current language; native shows them verbatim (no English in Swift).
    labels: {
      stop: t('alarm.stop'),
      snooze: t('alarm.snooze'),
      bothDone: t('notification.done'),
      bothSnooze: t('notification.snooze'),
    },
  };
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
        await AlarmKit.sync(wanted.map(toNativeAlarm));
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
