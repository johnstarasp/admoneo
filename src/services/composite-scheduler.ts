import * as AlarmKit from '@modules/alarm-kit';

import type { PlannedAlert } from '@/domain/alert-plan';

import type { AlertScheduler } from './alert-scheduler';
import { createAlarmScheduler, type AlarmScheduler } from './alarm-scheduler';

/**
 * Routes each planned alert to notifications or native alarms by its mode.
 *
 * - `isAlarmSupported()` (what the plan and UI see): AlarmKit exists and is not denied, so a reminder
 *   keeps its Alarm/Both mode while permission is still undecided.
 * - Alarms are only *scheduled* when authorized; otherwise (unsupported, denied, not yet decided)
 *   every alert goes to notifications so nothing is left silent.
 * - Settled occurrences (`dismissIds`) have their banners dismissed and their alarms stopped —
 *   before the sync, and never an alarm the plan still wants (a snoozed occurrence's re-ring).
 */
export function createCompositeScheduler(
  notifications: AlertScheduler,
  alarms: AlarmScheduler = createAlarmScheduler(),
): AlertScheduler {
  return {
    isAlarmSupported: () => AlarmKit.isSupported() && AlarmKit.getAuthorization() !== 'denied',
    presentedOccurrenceIds: () => notifications.presentedOccurrenceIds(),
    async apply(plan, dismissIds) {
      const supported = AlarmKit.isSupported();
      const usable = supported && AlarmKit.getAuthorization() === 'authorized';
      const toAlarms: PlannedAlert[] = [];
      const toNotifications: PlannedAlert[] = [];
      for (const a of plan) (usable && a.mode !== 'notification' ? toAlarms : toNotifications).push(a);

      if (supported) {
        const wanted = new Set(toAlarms.map((a) => a.id));
        const stop = [...dismissIds].filter((id) => !wanted.has(id));
        if (stop.length > 0) await alarms.stop(stop);
      }
      await notifications.apply(toNotifications, dismissIds);
      // Supported but unusable: an empty sync clears alarms left from before (permission revoked).
      if (supported) await alarms.apply(toAlarms);
    },
  };
}
