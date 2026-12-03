import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import type { QuickTimeKey } from '@/domain/quick-times';
import { useT } from '@/i18n';
import { space } from '@/theme';

import type { TimeOption } from '../use-edit-reminder-view-model';
import { Chip } from './Chip';

/** "In 30 min · In 1 h · Tonight 20:00 · Tomorrow 9:00 · Pick…" */
export const TimeChips = memo(function TimeChips({
  options,
  pickedLabel,
  onSelect,
  onPick,
}: {
  options: TimeOption[];
  /** Label of the picked date/time, shown on the Pick chip (selected) when set. */
  pickedLabel: string | null;
  onSelect: (key: QuickTimeKey) => void;
  onPick: () => void;
}) {
  const t = useT();
  return (
    <View style={styles.wrap}>
      {options.map((o) => (
        <Chip key={o.key} label={o.label} selected={o.selected} onPress={() => onSelect(o.key)} />
      ))}
      <Chip
        icon="calendar"
        label={pickedLabel ?? t('edit.pick')}
        accessibilityLabel={pickedLabel ?? t('a11y.pickDateTime')}
        selected={pickedLabel !== null}
        onPress={onPick}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
