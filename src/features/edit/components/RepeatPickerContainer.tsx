import { memo } from 'react';

import type { Weekday } from '@/domain/types';
import { useT } from '@/i18n';
import { formatWeekday } from '@/i18n/format';
import { useLocale } from '@/i18n/use-locale';

import { MAX_INTERVAL, MIN_INTERVAL, type RepeatSetting } from '../use-edit-reminder-view-model';
import { WEEK } from './constants';
import { repeatSummary, settingFor, type RepeatKind } from './repeat-setting';
import { RepeatPicker } from './RepeatPicker';

type RepeatPickerContainerProps = {
  value: RepeatSetting | null;
  when: number | null;
  monthDay: number | null;
  expanded: boolean;
  onToggle: () => void;
  onChange: (r: RepeatSetting | null) => void;
};

/** Repeat row's behaviour: switching kind, toggling weekdays, stepping the interval, and the summary. */
export const RepeatPickerContainer = memo(
  ({ value, when, monthDay, expanded, onToggle, onChange }: RepeatPickerContainerProps) => {
    const t = useT();
    const { lang } = useLocale();
    const current: RepeatKind = value?.kind ?? 'never';

    const pickKind = (k: RepeatKind) => {
      if (k === current) return;
      onChange(settingFor(k, when === null ? null : (new Date(when).getDay() as Weekday)));
    };
    const toggleDay = (day: Weekday) => {
      if (value?.kind !== 'weekly') return;
      const days = value.days.includes(day) ? value.days.filter((d) => d !== day) : [...value.days, day];
      onChange({ kind: 'weekly', days });
    };
    const days =
      value?.kind === 'weekly'
        ? WEEK.map((d) => ({
            day: d,
            short: formatWeekday(d, lang, 'short'),
            long: formatWeekday(d, lang, 'long'),
            on: value.days.includes(d),
          }))
        : null;
    const interval =
      value?.kind === 'everyNDays'
        ? {
            label: t('edit.everyNDays', { count: value.interval }),
            canDecrease: value.interval > MIN_INTERVAL,
            canIncrease: value.interval < MAX_INTERVAL,
            onDecrease: () => onChange({ kind: 'everyNDays', interval: value.interval - 1 }),
            onIncrease: () => onChange({ kind: 'everyNDays', interval: value.interval + 1 }),
          }
        : null;

    return (
      <RepeatPicker
        summary={repeatSummary(value, monthDay, lang, t)}
        current={current}
        expanded={expanded}
        days={days}
        interval={interval}
        onToggle={onToggle}
        onPickKind={pickKind}
        onToggleDay={toggleDay}
      />
    );
  },
);
RepeatPickerContainer.displayName = 'RepeatPickerContainer';
