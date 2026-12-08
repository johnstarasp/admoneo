import { memo } from 'react';
import { View } from 'react-native';

import type { SnoozeMinutes } from '@/domain/types';
import { useT } from '@/i18n';

import { SNOOZE_OPTIONS } from '../constants';
import { Chip } from './Chip';
import { OptionRow } from './OptionRow';
import { styles } from './SnoozePicker.styles';

/** Snooze length row: 5 / 10 / 15 / 30 min. */
export const SnoozePicker = memo(({
  value,
  expanded,
  onToggle,
  onChange,
}: {
  value: SnoozeMinutes;
  expanded: boolean;
  onToggle: () => void;
  onChange: (m: SnoozeMinutes) => void;
}) => {
  const t = useT();
  return (
    <OptionRow
      icon="snooze"
      label={t('edit.snooze')}
      value={t('edit.snoozeMinutes', { count: value })}
      expanded={expanded}
      onToggle={onToggle}>
      <View style={styles.wrap}>
        {SNOOZE_OPTIONS.map((m) => (
          <Chip key={m} label={t('edit.snoozeMinutes', { count: m })} selected={m === value} onPress={() => onChange(m)} />
        ))}
      </View>
    </OptionRow>
  );
});
SnoozePicker.displayName = 'SnoozePicker';

