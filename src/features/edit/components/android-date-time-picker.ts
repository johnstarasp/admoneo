import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';

import { telemetry } from '@/services/telemetry';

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
