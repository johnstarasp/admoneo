import { memo } from 'react';

import { Text } from '@/components/Text';

import { styles } from './SectionHeader.styles';

export const SectionHeader = memo(({ title }: { title: string }) => {
  return (
    <Text variant="title" accessibilityRole="header" style={styles.header}>
      {title}
    </Text>
  );
});
SectionHeader.displayName = 'SectionHeader';

