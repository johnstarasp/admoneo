import type { ReminderService } from './reminder-service';

let current: ReminderService | null = null;

/** The service owned by the mounted app, so background work in the same JS runtime reuses it. */
export function setAppService(service: ReminderService | null): void {
  current = service;
}

export function getAppService(): ReminderService | null {
  return current;
}
