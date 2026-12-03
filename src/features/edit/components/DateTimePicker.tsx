import RNDateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { memo } from 'react';
import { StyleSheet } from 'react-native';

import { telemetry } from '@/services/telemetry';
import { useTheme } from '@/theme';

/**
 * Android: the system date dialog, then the time dialog, as the library recommends (imperative).
 * Calls `onPick` once with the combined local date and time; a dismissal at either step picks nothing.
 */
export function openAndroidDateTimePicker({
  value,
  minimumDate,
  is24Hour,
  onPick,
}: {
  value: Date;
  minimumDate: Date;
  is24Hour: boolean;
  onPick: (ts: number) => void;
}): void {
  const onError = (e: Error) => telemetry.captureException(e, { op: 'edit.datePicker' });
  DateTimePickerAndroid.open({
    mode: 'date',
    value,
    minimumDate,
    onError,
    onValueChange: (_e, day) => {
      DateTimePickerAndroid.open({
        mode: 'time',
        value,
        is24Hour,
        onError,
        onValueChange: (_e2, time) => {
          onPick(
            new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.getHours(), time.getMinutes()).getTime(),
          );
        },
      });
    },
  });
}

/** iOS: the inline calendar + time picker, shown in place inside the sheet. */
export const InlineDateTimePicker = memo(function InlineDateTimePicker({
  value,
  minimumDate,
  onPick,
}: {
  value: Date;
  minimumDate: Date;
  onPick: (ts: number) => void;
}) {
  const { colors, scheme } = useTheme();
  return (
    <RNDateTimePicker
      mode="datetime"
      display="inline"
      value={value}
      minimumDate={minimumDate}
      accentColor={colors.tint}
      themeVariant={scheme}
      onValueChange={(_e, date) => onPick(date.getTime())}
      style={styles.inline}
    />
  );
});

const styles = StyleSheet.create({ inline: { alignSelf: 'stretch' } });
