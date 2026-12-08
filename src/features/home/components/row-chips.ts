import type { IconName } from '@/components/Icon';
import type { HomeItem } from '@/domain/home';
import type { ColorRole } from '@/theme';

export type RowChip = { icon: IconName; color: ColorRole; bg: ColorRole };

/** The alert badges a reminder row shows: repeat, alarm, notification. */
export const chipsFor = (item: HomeItem): RowChip[] => {
  const chips: RowChip[] = [];
  if (item.reminder.schedule.type === 'repeat') chips.push({ icon: 'repeat', color: 'repeat', bg: 'chipRepeatBg' });
  const mode = item.reminder.alertMode;
  if (mode === 'alarm' || mode === 'both') chips.push({ icon: 'alarm', color: 'alarm', bg: 'chipAlarmBg' });
  if (mode === 'notification' || mode === 'both') {
    chips.push({ icon: 'bell', color: 'notification', bg: 'chipNotificationBg' });
  }
  return chips;
};
