import type { Recurrence, Weekday } from './types';

/** A repeat as the edit sheet and the quick-add parser describe it (its time and day of month come from `when`). */
export type RepeatSetting =
  | { kind: 'daily' }
  | { kind: 'weekdays' }
  | { kind: 'weekly'; days: Weekday[] }
  | { kind: 'monthly' }
  | { kind: 'everyNDays'; interval: number };

/** The stored rule for a repeat starting at `when` (monthly on `dayOfMonth`). */
export const buildRule = (repeat: RepeatSetting, when: number, dayOfMonth: number): Recurrence => {
  const d = new Date(when);
  const time = { hour: d.getHours(), minute: d.getMinutes() };
  switch (repeat.kind) {
    case 'weekly':
      return { kind: 'weekly', days: [...repeat.days].sort((a, b) => a - b), time };
    case 'monthly':
      return { kind: 'monthly', dayOfMonth, time };
    case 'everyNDays':
      return { kind: 'everyNDays', interval: repeat.interval, time };
    default:
      return { kind: repeat.kind, time };
  }
};
