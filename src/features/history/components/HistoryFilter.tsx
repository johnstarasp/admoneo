import { memo } from 'react';
import { View } from 'react-native';

import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { HistoryFilter as Filter } from '@/domain/history';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import { FILTERS } from './constants';
import { styles } from './HistoryFilter.styles';

/** Segmented All · Done · Missed. */
export const HistoryFilter = memo(({
  value,
  onChange,
}: {
  value: Filter;
  onChange: (f: Filter) => void;
}) => {
  const t = useT();
  const { colors, shadows } = useTheme();
  const { isLarge } = useTextScale();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('history.filters')}
      style={[styles.track, { backgroundColor: colors.cardPressed }]}>
      {FILTERS.map((f) => {
        const selected = f.value === value;
        return (
          <Pressable
            key={f.value}
            onPress={() => onChange(f.value)}
            accessibilityRole="radio"
            accessibilityLabel={t(f.labelKey)}
            accessibilityState={{ selected, checked: selected }}
            hitSlop={2}
            style={[styles.segment, isLarge && styles.segmentLarge, selected ? [{ backgroundColor: colors.card }, shadows.card] : null]}>
            {/* Shrinks to fit rather than truncating ("Mis…", "Ολοκληρωμέ…" on a small phone at the default size).
                Large text: each segment is as wide as its label, so a long one (Ολοκληρωμένα) shrinks only a little. */}
            <Text variant="callout" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
              {t(f.labelKey)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
});
HistoryFilter.displayName = 'HistoryFilter';

