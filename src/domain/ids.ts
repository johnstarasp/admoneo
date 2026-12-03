import { randomUUID } from 'expo-crypto';

export function newId(): string {
  return randomUUID();
}

export function occurrenceId(reminderId: string, scheduledAt: number): string {
  return `${reminderId}@${scheduledAt}`;
}

/** Inverse of `occurrenceId`; null for anything that is not one. */
export function parseOccurrenceId(id: string): { reminderId: string; scheduledAt: number } | null {
  const sep = id.lastIndexOf('@');
  if (sep <= 0) return null;
  const reminderId = id.slice(0, sep);
  const scheduledAt = Number(id.slice(sep + 1));
  if (!Number.isSafeInteger(scheduledAt) || occurrenceId(reminderId, scheduledAt) !== id) return null;
  return { reminderId, scheduledAt };
}
