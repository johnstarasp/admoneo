import { randomUUID } from 'expo-crypto';

export function newId(): string {
  return randomUUID();
}

export function occurrenceId(reminderId: string, scheduledAt: number): string {
  return `${reminderId}@${scheduledAt}`;
}
