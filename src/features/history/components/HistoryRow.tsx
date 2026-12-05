import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { historyTime } from '@/domain/history';
import { startOfDay, type HomeItem } from '@/domain/home';
import { joinMeta } from '@/features/home/format';
import { outcomeLabel, snoozedLabel } from '@/features/shared/outcome';
import { useT } from '@/i18n';
import { formatDayHeader, formatTime } from '@/i18n/format';
import { useLocale } from '@/i18n/use-locale';
import { radii, space, useTheme } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

export const HistoryRow = memo(function HistoryRow({
  item,
  isFirst,
  isLast,
  onPress,
}: {
  item: HomeItem;
  isFirst: boolean;
  isLast: boolean;
  onPress: (item: HomeItem) => void;
}) {
  const t = useT();
  const { lang, uses24h } = useLocale();
  const { colors } = useTheme();
  const { isLarge } = useTextScale();
  const { reminder, occurrence: occ } = item;
  const clock = formatTime(occ.scheduledAt, lang, uses24h);
  // The row sits under the day it entered history; a slot skipped or done ahead of time is on another day.
  const slotDay =
    startOfDay(occ.scheduledAt) !== startOfDay(historyTime(occ)) ? formatDayHeader(occ.scheduledAt, lang) : null;
  const time = slotDay ? `${slotDay} · ${clock}` : clock;
  const outcomeColor = occ.status === 'done' ? 'done' : 'textMuted';
  const meta = joinMeta([outcomeLabel(occ, lang, uses24h, t), snoozedLabel(occ, t)]);
  return (
    <Pressable
      onPress={() => onPress(item)}
      accessibilityLabel={`${reminder.title}, ${time}, ${meta}`}
      style={[
        styles.row,
        { backgroundColor: colors.card },
        isFirst && styles.first,
        isLast ? styles.last : { borderBottomColor: colors.separator, borderBottomWidth: StyleSheet.hairlineWidth },
      ]}>
      <View style={styles.text}>
        <Text variant="headline" numberOfLines={isLarge ? 3 : 2}>
          {reminder.title}
        </Text>
        {isLarge ? (
          // Large text: the time joins the outcome under the title instead of squeezing the title.
          <Text variant="callout" color="textMuted">
            {`${time} · `}
            <Text variant="callout" color={outcomeColor}>
              {meta}
            </Text>
          </Text>
        ) : (
          <Text variant="callout" color={outcomeColor}>
            {meta}
          </Text>
        )}
      </View>
      {isLarge ? null : (
        <View style={styles.when}>
          {slotDay ? (
            <Text variant="callout" color="textMuted" style={styles.whenText}>
              {slotDay}
            </Text>
          ) : null}
          <Text variant="callout" color="textMuted" style={styles.whenText}>
            {clock}
          </Text>
        </View>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  first: { borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg },
  last: { borderBottomLeftRadius: radii.lg, borderBottomRightRadius: radii.lg },
  text: { flex: 1, gap: 2 },
  when: { alignItems: 'flex-end' },
  whenText: { textAlign: 'right' },
});
