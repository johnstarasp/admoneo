import { memo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';

import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { AlertMode } from '@/domain/types';
import { alertIcon } from '@/features/home/format';
import { useT } from '@/i18n';
import { radii, space, useTheme } from '@/theme';

/**
 * Narrowest segment (pt per unit of font scale) that still fits "Notification" / "Ειδοποίηση" and its
 * icon on one line at the 0.8 shrink floor. Narrower (very large Dynamic Type on a small phone), the
 * segments stack instead of truncating.
 */
const MIN_SEGMENT_WIDTH = 96;

/** Segmented Alarm / Notification / Both. Renders nothing when there is only one option. */
export const AlertModePicker = memo(function AlertModePicker({
  options,
  value,
  onChange,
}: {
  options: AlertMode[];
  value: AlertMode;
  onChange: (m: AlertMode) => void;
}) {
  const t = useT();
  const { colors, shadows } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  if (options.length < 2) return null;
  const stacked = width > 0 && width / options.length < MIN_SEGMENT_WIDTH * fontScale;
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  return (
    <View
      accessibilityRole="radiogroup"
      testID="alert-mode-picker"
      onLayout={onLayout}
      style={[styles.track, stacked ? styles.trackStacked : null, { backgroundColor: colors.cardPressed }]}>
      {options.map((m) => {
        const selected = m === value;
        return (
          <Pressable
            key={m}
            onPress={() => onChange(m)}
            accessibilityRole="radio"
            accessibilityLabel={t(`home.alertKind.${m}`)}
            accessibilityState={{ selected, checked: selected }}
            hitSlop={2}
            style={[
              styles.segment,
              stacked ? styles.segmentStacked : null,
              selected ? [{ backgroundColor: colors.card }, shadows.card] : null,
            ]}>
            {m === 'both' ? null : <Icon name={alertIcon(m)} size={15} color={selected ? 'text' : 'textMuted'} />}
            <Text
              variant="callout"
              color="text"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={styles.label}>
              {t(m === 'both' ? 'edit.alertBoth' : `home.alertKind.${m}`)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: radii.sm + 2, padding: 2, gap: 2 },
  trackStacked: { flexDirection: 'column' },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    paddingHorizontal: space.xs,
    paddingVertical: space.sm,
    borderRadius: radii.sm,
  },
  segmentStacked: { flex: 0 },
  label: { flexShrink: 1, textAlign: 'center' },
});
