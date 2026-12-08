import { View } from 'react-native';

import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { Weekday } from '@/domain/types';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';

import { Chip } from './Chip';
import { REPEAT_KINDS } from './constants';
import { OptionRow } from './OptionRow';
import type { RepeatKind } from './repeat-setting';
import { styles } from './RepeatPicker.styles';
import { StepButton } from './StepButton';

type RepeatPickerProps = {
  summary: string;
  current: RepeatKind;
  expanded: boolean;
  /** The week for a weekly repeat (Monday first), or null for other kinds. */
  days: { day: Weekday; short: string; long: string; on: boolean }[] | null;
  /** The "every N days" stepper, or null for other kinds. */
  interval: {
    label: string;
    canDecrease: boolean;
    canIncrease: boolean;
    onDecrease: () => void;
    onIncrease: () => void;
  } | null;
  onToggle: () => void;
  onPickKind: (k: RepeatKind) => void;
  onToggleDay: (d: Weekday) => void;
};

/** Repeat row: Never · Daily · Weekdays · Weekly (days) · Monthly · Custom (every N days). */
export const RepeatPicker = ({
  summary,
  current,
  expanded,
  days,
  interval,
  onToggle,
  onPickKind,
  onToggleDay,
}: RepeatPickerProps) => {
  const t = useT();
  const { colors } = useTheme();
  return (
    <OptionRow icon="repeat" label={t('edit.repeat')} value={summary} expanded={expanded} onToggle={onToggle}>
      <View style={styles.wrap}>
        {REPEAT_KINDS.map((k) => (
          <Chip key={k} label={t(`edit.repeatOption.${k}`)} selected={k === current} onPress={() => onPickKind(k)} />
        ))}
      </View>

      {days ? (
        <View style={styles.days}>
          {days.map(({ day, short, long, on }) => (
            <Pressable
              key={day}
              onPress={() => onToggleDay(day)}
              accessibilityRole="checkbox"
              accessibilityLabel={long}
              accessibilityState={{ checked: on }}
              hitSlop={2}
              style={[styles.day, { backgroundColor: on ? colors.tint : colors.background }]}>
              <Text variant="caption" color={on ? 'onTint' : 'text'} numberOfLines={1}>
                {short}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {interval ? (
        <View style={styles.stepper}>
          <StepButton
            icon="minus"
            label={t('a11y.decreaseInterval')}
            disabled={!interval.canDecrease}
            onPress={interval.onDecrease}
          />
          <Text variant="headline" style={styles.stepValue} accessibilityLiveRegion="polite">
            {interval.label}
          </Text>
          <StepButton
            icon="plus"
            label={t('a11y.increaseInterval')}
            disabled={!interval.canIncrease}
            onPress={interval.onIncrease}
          />
        </View>
      ) : null}
    </OptionRow>
  );
};
