import type { Occurrence, Reminder } from '@/domain/types';

export function makeReminder(partial: Partial<Reminder> = {}): Reminder {
  return {
    id: 'r1',
    title: 'Take medication',
    note: null,
    alertMode: 'alarm',
    schedule: { type: 'once', dueAt: 1_000_000 },
    snoozeMinutes: 10,
    status: 'active',
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
    ...partial,
  };
}

export function makeOccurrence(partial: Partial<Occurrence> = {}): Occurrence {
  return {
    id: 'o1',
    reminderId: 'r1',
    scheduledAt: 1_000_000,
    fireAt: 1_000_000,
    status: 'pending',
    snoozeCount: 0,
    completedAt: null,
    updatedAt: 1,
    deletedAt: null,
    plannedTz: 'Europe/Athens',
    ...partial,
  };
}
