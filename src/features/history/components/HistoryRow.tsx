import { StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { SelectionCheckbox } from '@/features/shared/selection/SelectionCheckbox';
import { useTheme } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import { styles } from './HistoryRow.styles';

type HistoryRowProps = {
  title: string;
  clock: string;
  /** The slot's day when it differs from the day the row is listed under. */
  slotDay: string | null;
  /** slotDay + clock, for the large-text layout and the accessibility label. */
  time: string;
  /** Outcome and snooze count. */
  meta: string;
  isDone: boolean;
  isFirst: boolean;
  isLast: boolean;
  /** Selection mode: the row shows a checkbox and a tap toggles it. */
  selecting: boolean;
  selected: boolean;
  onPress: () => void;
  onLongPress: () => void;
};

/** One past occurrence: title, outcome, and its time. */
export const HistoryRow = ({
  title,
  clock,
  slotDay,
  time,
  meta,
  isDone,
  isFirst,
  isLast,
  selecting,
  selected,
  onPress,
  onLongPress,
}: HistoryRowProps) => {
  const { colors } = useTheme();
  const { isLarge } = useTextScale();
  const outcomeColor = isDone ? 'done' : 'textMuted';
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityLabel={`${title}, ${time}, ${meta}`}
      accessibilityRole={selecting ? 'checkbox' : 'button'}
      accessibilityState={selecting ? { checked: selected } : undefined}
      style={[
        styles.row,
        { backgroundColor: colors.card },
        isFirst && styles.first,
        isLast ? styles.last : { borderBottomColor: colors.separator, borderBottomWidth: StyleSheet.hairlineWidth },
      ]}>
      {selecting ? <SelectionCheckbox checked={selected} /> : null}
      <View style={styles.text}>
        <Text variant="headline" numberOfLines={isLarge ? 3 : 2}>
          {title}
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
};
