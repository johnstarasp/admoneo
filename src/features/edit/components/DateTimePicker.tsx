import RNDateTimePicker from '@react-native-community/datetimepicker';
import { memo } from 'react';

import { useTheme } from '@/theme';

import { styles } from './DateTimePicker.styles';

/** iOS: the inline calendar + time picker, shown in place inside the sheet. */
export const InlineDateTimePicker = memo(({
  value,
  minimumDate,
  onPick,
}: {
  value: Date;
  minimumDate: Date;
  onPick: (ts: number) => void;
}) => {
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
InlineDateTimePicker.displayName = 'InlineDateTimePicker';

