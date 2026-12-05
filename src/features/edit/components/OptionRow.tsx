import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { space, useTheme } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

/** "↻ Repeat — Never ›" row that expands its options in place, so the sheet never nests. */
export function OptionRow({
  icon,
  label,
  value,
  expanded,
  onToggle,
  children,
}: {
  icon: IconName;
  label: string;
  value: string;
  expanded: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const { isLarge } = useTextScale();
  return (
    <View>
      <Pressable
        onPress={onToggle}
        accessibilityLabel={`${label}, ${value}`}
        accessibilityState={{ expanded }}
        style={styles.row}>
        <Icon name={icon} size={18} color="textMuted" />
        {isLarge ? (
          // Large text: the value goes under the label, so neither is squeezed into breaking mid-word.
          <View style={styles.stacked}>
            <Text variant="body">{label}</Text>
            <Text variant="body" color="textMuted">
              {value}
            </Text>
          </View>
        ) : (
          <>
            <Text variant="body" style={styles.label}>
              {label}
            </Text>
            <Text variant="body" color="textMuted" style={styles.value}>
              {value}
            </Text>
          </>
        )}
        <View style={expanded ? styles.chevronOpen : null}>
          <Icon name="chevron-right" size={14} color="textMuted" />
        </View>
      </Pressable>
      {expanded ? (
        <View style={[styles.body, { borderTopColor: colors.separator }]}>{children}</View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm },
  label: { flexShrink: 0 },
  value: { flex: 1, textAlign: 'right' },
  stacked: { flex: 1 },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
  body: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: space.md, gap: space.md },
});
