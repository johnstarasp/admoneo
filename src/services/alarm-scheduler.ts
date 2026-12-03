import * as AlarmKit from '@modules/alarm-kit';
import type { NativeAlarm } from '@modules/alarm-kit';
import { t } from 'i18next';

import type { PlannedAlert } from '@/domain/alert-plan';

import { telemetry } from './telemetry';

/** Native alarm side of the alert layer (iOS 26+ AlarmKit). Never throws: failures are reported. */
export interface AlarmScheduler {
  /** Makes the scheduled alarms equal the alarm/both alerts of `alarmAlerts` (matched by occurrence id). */
  apply(alarmAlerts: PlannedAlert[]): Promise<void>;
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

export function createAlarmScheduler(): AlarmScheduler {
  return {
    async apply(alarmAlerts) {
      try {
        await AlarmKit.sync(alarmAlerts.filter(isAlarm).map(toNativeAlarm));
      } catch (e) {
        telemetry.captureException(e, { op: 'alarm.sync' });
      }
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
