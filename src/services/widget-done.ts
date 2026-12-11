import * as AlarmKit from '@modules/alarm-kit';

import { analytics } from './analytics';
import type { ReminderService } from './reminder-service';
import { telemetry } from './telemetry';

/** The service's exactly-once key for one Done tap on the widget. */
export const widgetDoneKey = (tap: AlarmKit.WidgetDoneTap) => `widget:${tap.occurrenceId}:${tap.at}`;

/**
 * Applies the Done taps on the widget (iOS 17+) to the database: each occurrence is marked done exactly once (the key
 * is recorded in the same transaction) and only then forgotten natively, so a crash in between retries it as a no-op.
 * Native has already cancelled their notifications and alarms, and the alert plan leaves out any still queued, so
 * nothing rings for them in the meantime. Never throws; returns how many were applied.
 */
export async function applyWidgetDone(service: Pick<ReminderService, 'markDone'>): Promise<number> {
  let applied = 0;
  for (const tap of AlarmKit.pendingWidgetDone()) {
    try {
      const outcome = await service.markDone(tap.occurrenceId, { actionKey: widgetDoneKey(tap) });
      if (outcome === 'done') {
        applied++;
        analytics.event('reminder_done', { source: 'widget' });
      }
      AlarmKit.clearWidgetDone([tap.occurrenceId]);
    } catch (e) {
      telemetry.captureException(e, { op: 'widget.done' }); // stays queued; the next drain retries it
    }
  }
  return applied;
}
