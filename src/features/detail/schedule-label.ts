import type { TFunction } from 'i18next';

import type { Schedule } from '@/domain/types';
import { formatDayHeader, formatTime, formatWeekday } from '@/i18n/format';
import type { Language } from '@/i18n';

/** Human schedule line: "Thu, Dec 3 · 18:00" for one-time, "Every day · 09:00" for repeats. */
export function scheduleLabel(schedule: Schedule, lang: Language, uses24h: boolean, t: TFunction): string {
  if (schedule.type === 'once') {
    return `${formatDayHeader(schedule.dueAt, lang)} · ${formatTime(schedule.dueAt, lang, uses24h)}`;
  }
  const { rule } = schedule;
  const time = formatTime(new Date(2026, 0, 1, rule.time.hour, rule.time.minute).getTime(), lang, uses24h);
  let summary: string;
  switch (rule.kind) {
    case 'weekly':
      summary = [...rule.days]
        .sort((a, b) => a - b)
        .map((d) => formatWeekday(d, lang, 'short'))
        .join(', ');
      break;
    case 'monthly':
      summary = t('edit.repeatValue.monthly', { day: rule.dayOfMonth });
      break;
    case 'everyNDays':
      summary = t('edit.everyNDays', { count: rule.interval });
      break;
    default:
      summary = t(`edit.repeatValue.${rule.kind}`);
  }
  return `${summary} · ${time}`;
}
