import type { Recurrence } from '@/domain/types';

import type { RepeatKindParam } from './analytics';

/** A repeat rule's kind as analytics reports it. */
export const REPEAT_KIND_PARAM: Record<Recurrence['kind'], RepeatKindParam> = {
  daily: 'daily',
  weekdays: 'weekdays',
  weekly: 'weekly',
  monthly: 'monthly',
  everyNDays: 'every_n_days',
};
