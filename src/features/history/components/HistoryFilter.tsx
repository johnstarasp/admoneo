import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { HistoryFilter as Filter } from '@/domain/history';
import { useT } from '@/i18n';
import { radii, space, useTheme } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

const FILTERS: readonly { value: Filter; labelKey: 'history.filterAll' | 'history.filterDone' | 'history.filterMissed' }[] = [
  { value: 'all', labelKey: 'history.filterAll' },
  { value: 'done', labelKey: 'history.filterDone' },
  { value: 'missed', labelKey: 'history.filterMissed' },
];

/** Segmented All · Done · Missed. */
export const HistoryFilter = memo(function HistoryFilter({
  value,
  onChange,
}: {
  value: Filter;
  onChange: (f: Filter) => void;
}) {
  const t = useT();
  const { colors, shadows } = useTheme();
  const { isEnlarged, isLarge } = useTextScale();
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
            {/* Enlarged text: shrinks to fit rather than truncating ("Mis…"); the default size is left as it was.
                Large text: each segment is as wide as its label, so a long one (Ολοκληρωμένα) shrinks only a little. */}
            <Text variant="callout" numberOfLines={1} adjustsFontSizeToFit={isEnlarged} minimumFontScale={0.5}>
              {t(f.labelKey)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: radii.sm + 2, padding: 2, gap: 2 },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xs,
    paddingVertical: space.sm,
    borderRadius: radii.sm,
  },
  // flex: 0 so Yoga does not turn the basis back into 0 (flex: 1 above); grow and shrink stay explicit.
  segmentLarge: { flex: 0, flexGrow: 1, flexShrink: 1, flexBasis: 'auto' },
});
