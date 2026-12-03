import type { TFunction } from 'i18next';

import type { AlertMode, Schedule } from '@/domain/types';
import type { IconName } from '@/components/Icon';

/** Short lowercase repeat description for row meta ("every day"), or null for one-time reminders. */
export function repeatMeta(schedule: Schedule, t: TFunction): string | null {
  if (schedule.type !== 'repeat') return null;
  const rule = schedule.rule;
  if (rule.kind === 'everyNDays') return t('home.repeatMeta.everyNDays', { count: rule.interval });
  return t(`home.repeatMeta.${rule.kind}`);
}

export function alertIcon(mode: AlertMode): IconName {
  return mode === 'notification' ? 'bell' : 'alarm';
}

/** Joins meta fragments with the list separator used across Home. */
export function joinMeta(parts: (string | null | false)[]): string {
  return parts.filter((p): p is string => typeof p === 'string' && p.length > 0).join(' · ');
}
