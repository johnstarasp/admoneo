import type { TFunction } from 'i18next';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { Weekday } from '@/domain/types';
import { useT } from '@/i18n';
import { formatWeekday } from '@/i18n/format';
import { useLocale } from '@/i18n/use-locale';
import type { Language } from '@/i18n';
import { radii, space, useTheme } from '@/theme';

import { MAX_INTERVAL, MIN_INTERVAL, type RepeatSetting } from '../use-edit-reminder-view-model';
import { Chip } from './Chip';
import { OptionRow } from './OptionRow';

type Kind = 'never' | RepeatSetting['kind'];
const KINDS: readonly Kind[] = ['never', 'daily', 'weekdays', 'weekly', 'monthly', 'everyNDays'];
// Monday first, as in Greece and most of Europe.
const WEEK: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 0];
const DEFAULT_INTERVAL = 2;

function settingFor(kind: Kind, whenDay: Weekday | null): RepeatSetting | null {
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
}

export function repeatSummary(
  repeat: RepeatSetting | null,
  dayOfMonth: number | null,
  lang: Language,
  t: TFunction,
): string {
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
}

function StepButton({ icon, label, disabled, onPress }: { icon: 'plus' | 'minus'; label: string; disabled: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={[styles.step, { backgroundColor: colors.background, opacity: disabled ? 0.4 : 1 }]}>
      <Icon name={icon} size={18} color="text" />
    </Pressable>
  );
}

/** Repeat row: Never · Daily · Weekdays · Weekly (days) · Monthly · Custom (every N days). */
export const RepeatPicker = memo(function RepeatPicker({
  value,
  when,
  monthDay,
  expanded,
  onToggle,
  onChange,
}: {
  value: RepeatSetting | null;
  when: number | null;
  monthDay: number | null;
  expanded: boolean;
  onToggle: () => void;
  onChange: (r: RepeatSetting | null) => void;
}) {
  const t = useT();
  const { lang } = useLocale();
  const { colors } = useTheme();
  const whenDate = when === null ? null : new Date(when);
  const current: Kind = value?.kind ?? 'never';

  const toggleDay = (day: Weekday) => {
    if (value?.kind !== 'weekly') return;
    const days = value.days.includes(day) ? value.days.filter((d) => d !== day) : [...value.days, day];
    onChange({ kind: 'weekly', days });
  };

  return (
    <OptionRow
      icon="repeat"
      label={t('edit.repeat')}
      value={repeatSummary(value, monthDay, lang, t)}
      expanded={expanded}
      onToggle={onToggle}>
      <View style={styles.wrap}>
        {KINDS.map((k) => (
          <Chip
            key={k}
            label={t(`edit.repeatOption.${k}`)}
            selected={k === current}
            onPress={() => {
              if (k !== current) onChange(settingFor(k, whenDate ? (whenDate.getDay() as Weekday) : null));
            }}
          />
        ))}
      </View>

      {value?.kind === 'weekly' ? (
        <View style={styles.days}>
          {WEEK.map((d) => {
            const on = value.days.includes(d);
            return (
              <Pressable
                key={d}
                onPress={() => toggleDay(d)}
                accessibilityRole="checkbox"
                accessibilityLabel={formatWeekday(d, lang, 'long')}
                accessibilityState={{ checked: on }}
                hitSlop={2}
                style={[styles.day, { backgroundColor: on ? colors.tint : colors.background }]}>
                <Text variant="caption" color={on ? 'onTint' : 'text'} numberOfLines={1}>
                  {formatWeekday(d, lang, 'short')}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {value?.kind === 'everyNDays' ? (
        <View style={styles.stepper}>
          <StepButton
            icon="minus"
            label={t('a11y.decreaseInterval')}
            disabled={value.interval <= MIN_INTERVAL}
            onPress={() => onChange({ kind: 'everyNDays', interval: value.interval - 1 })}
          />
          <Text variant="headline" style={styles.stepValue} accessibilityLiveRegion="polite">
            {t('edit.everyNDays', { count: value.interval })}
          </Text>
          <StepButton
            icon="plus"
            label={t('a11y.increaseInterval')}
            disabled={value.interval >= MAX_INTERVAL}
            onPress={() => onChange({ kind: 'everyNDays', interval: value.interval + 1 })}
          />
        </View>
      ) : null}
    </OptionRow>
  );
});

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  day: {
    flexGrow: 1,
    flexBasis: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xs,
    borderRadius: radii.sm,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  step: { borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  stepValue: { flex: 1, textAlign: 'center' },
});
