import { memo } from 'react';
import { View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';

import type { QuickParseSegment } from '../quick-parse-label';
import { styles } from './QuickParseChip.styles';

type QuickParseChipProps = {
  /** "Tomorrow · 18:00" */
  summary: string;
  /** "Understood: Tomorrow at 18:00. Double-tap to use." */
  a11yLabel: string;
  /** The typed title, the understood words marked. */
  segments: QuickParseSegment[];
  useLabel: string;
  dismissLabel: string;
  onUse: () => void;
  onDismiss: () => void;
};

/** What quick add understood in the title: tap to use it, × to hide it. */
export const QuickParseChip = memo(
  ({ summary, a11yLabel, segments, useLabel, dismissLabel, onUse, onDismiss }: QuickParseChipProps) => {
    const { colors } = useTheme();
    return (
      <View
        testID="quick-parse-chip"
        style={[styles.chip, { backgroundColor: colors.card, borderColor: colors.tint }]}>
        <Pressable onPress={onUse} accessibilityLabel={a11yLabel} hitSlop={0} style={styles.body}>
          <View style={styles.texts}>
            <View style={styles.summaryRow}>
              <Icon name="sparkles" size={15} color="tint" />
              <Text variant="headline" style={styles.summary}>
                {summary}
              </Text>
            </View>
            <Text variant="caption" color="textMuted">
              {segments.map((s, i) =>
                s.matched ? (
                  <Text key={i} variant="caption" color="tint" style={styles.matched}>
                    {s.text}
                  </Text>
                ) : (
                  s.text
                ),
              )}
            </Text>
          </View>
          <View style={[styles.use, { backgroundColor: colors.tint }]}>
            <Text variant="callout" color="onTint">
              {useLabel}
            </Text>
          </View>
        </Pressable>
        <Pressable onPress={onDismiss} accessibilityLabel={dismissLabel} hitSlop={0} style={styles.dismiss}>
          <Icon name="close" size={16} color="textMuted" />
        </Pressable>
      </View>
    );
  },
);
QuickParseChip.displayName = 'QuickParseChip';
