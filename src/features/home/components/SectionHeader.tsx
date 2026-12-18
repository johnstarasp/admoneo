import { memo } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/Text';

import { styles } from './SectionHeader.styles';

type SectionHeaderProps = {
  title: string;
  /** A trailing text button (e.g. "Select all" for the day while selecting). */
  action?: { label: string; onPress: () => void };
};

export const SectionHeader = memo(({ title, action }: SectionHeaderProps) => {
  return (
    <View style={styles.row}>
      <Text variant="title" accessibilityRole="header" style={styles.header}>
        {title}
      </Text>
      {action ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${action.label}, ${title}`} onPress={action.onPress} hitSlop={8} style={styles.action}>
          <Text variant="callout" color="tint">
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
});
SectionHeader.displayName = 'SectionHeader';
