import { memo } from 'react';
import { StyleSheet } from 'react-native';

import { Text } from '@/components/Text';
import { space } from '@/theme';

export const SectionHeader = memo(function SectionHeader({ title }: { title: string }) {
  return (
    <Text variant="title" accessibilityRole="header" style={styles.header}>
      {title}
    </Text>
  );
});

const styles = StyleSheet.create({
  header: { paddingTop: space.xl, paddingBottom: space.sm, paddingHorizontal: space.xs },
});
