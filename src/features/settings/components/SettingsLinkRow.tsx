import { StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { space } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

/**
 * One Settings row: label on the left, status on the right ("Alarms  On"). With `onPress` the whole
 * row is pressable; `action` shows the status in the tint colour, as a link ("Off — Open Settings").
 * The accessible label is "label, value" either way. Large text: the status goes under the label, so
 * neither is squeezed into breaking mid-word.
 */
export function SettingsLinkRow({
  label,
  value,
  onPress,
  action = false,
  accessibilityRole = 'link',
}: {
  label: string;
  value: string;
  onPress?: () => void;
  action?: boolean;
  accessibilityRole?: 'link' | 'button';
}) {
  const { isLarge } = useTextScale();
  const a11yLabel = `${label}, ${value}`;
  const rowStyle = [styles.row, isLarge && styles.rowLarge];
  const content = (
    <>
      <Text variant="body">{label}</Text>
      <Text variant="body" color={action ? 'tint' : 'textMuted'} style={!isLarge && styles.value}>
        {value}
      </Text>
    </>
  );
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={a11yLabel} style={rowStyle}>
        {content}
      </View>
    );
  }
  return (
    <Pressable onPress={onPress} accessibilityRole={accessibilityRole} accessibilityLabel={a11yLabel} style={rowStyle}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, gap: space.md },
  rowLarge: { flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', gap: 2 },
  value: { flexShrink: 1, textAlign: 'right' },
});
