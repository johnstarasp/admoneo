import { Switch, View } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import { styles } from '../SettingsScreen.styles';

type SwitchRowProps = {
  label: string;
  hint: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  testID: string;
};

/** A Settings switch with its label and a hint under it. Large text: the switch goes under the text, which then gets the full width. */
export const SwitchRow = ({ label, hint, value, onValueChange, testID }: SwitchRowProps) => {
  const { colors } = useTheme();
  const { isLarge } = useTextScale();
  return (
    <View style={[styles.switchRow, isLarge && styles.switchRowLarge]}>
      <View style={styles.switchText}>
        <Text variant="body">{label}</Text>
        <Text variant="callout" color="textMuted">
          {hint}
        </Text>
      </View>
      <Switch
        testID={testID}
        value={value}
        onValueChange={onValueChange}
        accessibilityLabel={label}
        accessibilityRole="switch"
        thumbColor={colors.switchThumb}
        trackColor={{ true: colors.tint, false: colors.switchTrackOff }}
        ios_backgroundColor={colors.switchTrackOff}
      />
    </View>
  );
};
