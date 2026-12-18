import { memo } from 'react';

import { historyTime } from '@/domain/history';
import { startOfDay, type HomeItem } from '@/domain/home';
import { joinMeta } from '@/features/home/format';
import { outcomeLabel, snoozedLabel } from '@/features/shared/outcome';
import { useT } from '@/i18n';
import { formatDayHeader, formatTime } from '@/i18n/format';
import { useLocale } from '@/i18n/use-locale';

import { HistoryRow } from './HistoryRow';

type HistoryRowContainerProps = {
  item: HomeItem;
  isFirst: boolean;
  isLast: boolean;
  selecting: boolean;
  selected: boolean;
  onPress: (item: HomeItem) => void;
  onLongPress: (item: HomeItem) => void;
};

/** Prepares one history row's time and outcome texts. */
export const HistoryRowContainer = memo(({ item, isFirst, isLast, selecting, selected, onPress, onLongPress }: HistoryRowContainerProps) => {
  const t = useT();
  const { lang, uses24h } = useLocale();
  const { reminder, occurrence: occ } = item;
  const clock = formatTime(occ.scheduledAt, lang, uses24h);
  // The row sits under the day it entered history; a slot skipped or done ahead of time is on another day.
  const slotDay =
    startOfDay(occ.scheduledAt) !== startOfDay(historyTime(occ)) ? formatDayHeader(occ.scheduledAt, lang) : null;
  const time = slotDay ? `${slotDay} · ${clock}` : clock;
  const meta = joinMeta([outcomeLabel(occ, lang, uses24h, t), snoozedLabel(occ, t)]);
  return (
    <HistoryRow
      title={reminder.title}
      clock={clock}
      slotDay={slotDay}
      time={time}
      meta={meta}
      isDone={occ.status === 'done'}
      isFirst={isFirst}
      isLast={isLast}
      selecting={selecting}
      selected={selected}
      onPress={() => onPress(item)}
      onLongPress={() => onLongPress(item)}
    />
  );
});
HistoryRowContainer.displayName = 'HistoryRowContainer';
