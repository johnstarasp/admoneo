import type { PlannedAlert } from '@/domain/alert-plan';

/** Port to the native alert layer. */
export interface AlertScheduler {
  isAlarmSupported(): boolean;
  /**
   * Replaces every scheduled alert with `plan`, then dismisses presented alerts whose occurrence
   * is not in `keepPresented` (the still-open occurrences that have already fired).
   */
  apply(plan: PlannedAlert[], keepPresented: ReadonlySet<string>): Promise<void>;
}
