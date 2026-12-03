import type { TFunction } from 'i18next';

import type { Occurrence } from '@/domain/types';
import type { Language } from '@/i18n';
import { formatTime } from '@/i18n/format';

/** "✓ Done at 18:12" / "Missed" / "Skipped" for a non-pending occurrence. */
export function outcomeLabel(occ: Occurrence, lang: Language, uses24h: boolean, t: TFunction): string {
  if (occ.status === 'done') return t('detail.doneAt', { time: formatTime(occ.completedAt ?? occ.fireAt, lang, uses24h) });
  return occ.status === 'skipped' ? t('detail.skipped') : t('detail.missed');
}

/** "snoozed 2×", or null when never snoozed. */
export function snoozedLabel(occ: Occurrence, t: TFunction): string | null {
  return occ.snoozeCount > 0 ? t('edit.snoozedCount', { count: occ.snoozeCount }) : null;
}
