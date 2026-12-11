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
 * - "Both" is scheduled twice: the alarm rings and the notification (with Done/Snooze) arrives at the
 *   same time, so the reminder is still in Notification Center however the alarm was dismissed.
 * - An alarm AlarmKit failed to schedule is sent as a notification instead (it has no alarm, so
 *   it cannot ring twice).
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
    async apply(fullPlan, dismissIds) {
      // Marked done on the widget but not applied to the database yet (its native side already cancelled them):
      // whatever path schedules first, it must not bring their notification or alarm back.
      const doneOnWidget = new Set(AlarmKit.pendingWidgetDone().map((d) => d.occurrenceId));
      const plan = doneOnWidget.size === 0 ? fullPlan : fullPlan.filter((a) => !doneOnWidget.has(a.id));
      const supported = AlarmKit.isSupported();
      const usable = supported && AlarmKit.getAuthorization() === 'authorized';
      const wantedAsAlarm = (a: PlannedAlert) => usable && a.mode !== 'notification';
      const wantedAsNotification = (a: PlannedAlert) => !wantedAsAlarm(a) || a.mode === 'both';
      const toAlarms = plan.filter(wantedAsAlarm);

      if (supported) {
        const wanted = new Set(toAlarms.map((a) => a.id));
        const stop = [...dismissIds].filter((id) => !wanted.has(id));
        if (stop.length > 0) await alarms.stop(stop);
      }
      // Supported but unusable: an empty sync clears alarms left from before (permission revoked).
      const failed = supported ? await alarms.apply(toAlarms) : [];
      const fallback = new Set(failed.map((a) => a.id));
      await notifications.apply(
        plan.filter((a) => wantedAsNotification(a) || fallback.has(a.id)),
        dismissIds,
      );
    },
  };
}
