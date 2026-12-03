import type { PlannedAlert } from '@/domain/alert-plan';

/** Port to the native alert layer. `apply` replaces every scheduled alert with `plan`. */
export interface AlertScheduler {
  isAlarmSupported(): boolean;
  apply(plan: PlannedAlert[]): Promise<void>;
}
