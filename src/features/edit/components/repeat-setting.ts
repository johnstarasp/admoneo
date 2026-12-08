import type { TFunction } from 'i18next';

import type { Weekday } from '@/domain/types';
import type { Language } from '@/i18n';
import { formatWeekday } from '@/i18n/format';

import type { RepeatSetting } from '../use-edit-reminder-view-model';
import { DEFAULT_INTERVAL, WEEK } from './constants';

export type RepeatKind = 'never' | RepeatSetting['kind'];

/** The repeat a newly picked kind starts with (weekly starts on the reminder's own weekday). */
export const settingFor = (kind: RepeatKind, whenDay: Weekday | null): RepeatSetting | null => {
  switch (kind) {
    case 'never':
      return null;
    case 'weekly':
      return { kind: 'weekly', days: whenDay === null ? [] : [whenDay] };
    case 'everyNDays':
      return { kind: 'everyNDays', interval: DEFAULT_INTERVAL };
    default:
      return { kind };
  }
};

/** The Repeat row's value: "Never", "Mon, Wed", "Monthly on the 8th", "Every 3 days"... */
export const repeatSummary = (
  repeat: RepeatSetting | null,
  dayOfMonth: number | null,
  lang: Language,
  t: TFunction,
): string => {
  if (repeat === null) return t('edit.repeatValue.never');
  switch (repeat.kind) {
    case 'weekly':
      return repeat.days.length === 0
        ? t('edit.repeatValue.weekly')
        : WEEK.filter((d) => repeat.days.includes(d))
            .map((d) => formatWeekday(d, lang, 'short'))
            .join(', ');
    case 'monthly':
      return dayOfMonth === null ? t('edit.repeatOption.monthly') : t('edit.repeatValue.monthly', { day: dayOfMonth });
    case 'everyNDays':
      return t('edit.everyNDays', { count: repeat.interval });
    default:
      return t(`edit.repeatValue.${repeat.kind}`);
  }
};
