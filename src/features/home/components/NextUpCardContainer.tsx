import { memo } from 'react';

import type { HomeItem } from '@/domain/home';
import { useNow } from '@/hooks/use-now';
import { useT } from '@/i18n';
import { formatCountdownTarget } from '@/i18n/format';
import { useLocale } from '@/i18n/use-locale';

import { alertIcon, joinMeta } from '../format';
import { NextUpCard } from './NextUpCard';

type NextUpCardContainerProps = {
  item: HomeItem;
  onOpen: (item: HomeItem) => void;
  onDone: (occId: string) => void;
  onSnooze: (occId: string) => void;
  onEdit: (reminderId: string) => void;
};

/** Prepares the Next up card's texts (re-read each minute) and binds its actions to the occurrence. */
export const NextUpCardContainer = memo(({ item, onOpen, onDone, onSnooze, onEdit }: NextUpCardContainerProps) => {
  const t = useT();
  const { lang, uses24h } = useLocale();
  const { reminder, occurrence } = item;
  const now = useNow(60_000);
  const time = formatCountdownTarget(occurrence.fireAt, now, lang, uses24h);
  return (
    <NextUpCard
      cardKey={occurrence.id}
      title={reminder.title}
      icon={alertIcon(reminder.alertMode)}
      label={joinMeta([t('home.nextUp'), t(`home.alertKind.${reminder.alertMode}`)])}
      snoozedText={occurrence.snoozeCount > 0 ? t('edit.snoozedCount', { count: occurrence.snoozeCount }) : null}
      time={time}
      fireAt={occurrence.fireAt}
      a11yLabel={t('a11y.nextUp', { title: reminder.title, time })}
      snoozeLabel={t('actions.plusMinutes', { count: reminder.snoozeMinutes })}
      onOpen={() => onOpen(item)}
      onDone={() => onDone(occurrence.id)}
      onSnooze={() => onSnooze(occurrence.id)}
      onEdit={() => onEdit(reminder.id)}
    />
  );
});
NextUpCardContainer.displayName = 'NextUpCardContainer';
