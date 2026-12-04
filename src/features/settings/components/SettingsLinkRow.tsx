import { StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { space } from '@/theme';

/**
 * One Settings row: label on the left, status on the right ("Alarms  On"). With `onPress` the whole
 * row is pressable; `action` shows the status in the tint colour, as a link ("Off — Open Settings").
 * The accessible label is "label, value" either way.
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
  const a11yLabel = `${label}, ${value}`;
  const content = (
    <>
      <Text variant="body">{label}</Text>
      <Text variant="body" color={action ? 'tint' : 'textMuted'} style={styles.value}>
        {value}
      </Text>
    </>
  );
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={a11yLabel} style={styles.row}>
        {content}
      </View>
    );
  }
  return (
    <Pressable onPress={onPress} accessibilityRole={accessibilityRole} accessibilityLabel={a11yLabel} style={styles.row}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, gap: space.md },
  value: { flexShrink: 1, textAlign: 'right' },
});
