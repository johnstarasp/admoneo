import type { PlannedAlert } from '@/domain/alert-plan';

/** Port to the native alert layer. */
export interface AlertScheduler {
  isAlarmSupported(): boolean;
  /** Occurrence ids of this app's alerts currently shown in the tray / Notification Center. */
  presentedOccurrenceIds(): Promise<string[]>;
  /**
   * Replaces every scheduled alert with `plan`, then dismisses the presented alerts of the
   * occurrences in `dismissIds` (those known to be settled).
   */
  apply(plan: PlannedAlert[], dismissIds: ReadonlySet<string>): Promise<void>;
}
