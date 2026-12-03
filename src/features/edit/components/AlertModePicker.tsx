import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { AlertMode } from '@/domain/types';
import { alertIcon } from '@/features/home/format';
import { useT } from '@/i18n';
import { radii, space, useTheme } from '@/theme';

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
  if (options.length < 2) return null;
  return (
    <View accessibilityRole="radiogroup" style={[styles.track, { backgroundColor: colors.cardPressed }]}>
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
            style={[styles.segment, selected ? [{ backgroundColor: colors.card }, shadows.card] : null]}>
            {m === 'both' ? null : <Icon name={alertIcon(m)} size={15} color={selected ? 'text' : 'textMuted'} />}
            <Text variant="callout" color="text" style={styles.label}>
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
  label: { flexShrink: 1, textAlign: 'center' },
});
