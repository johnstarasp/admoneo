import { memo } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/Text';

import { styles } from './NotesEmptyState.styles';

type NotesEmptyStateProps = { title: string; body: string | null };

/** Nothing to show: no notes yet, nothing in this filter, or no search matches. */
export const NotesEmptyState = memo(({ title, body }: NotesEmptyStateProps) => (
  <View style={styles.container}>
    <Text variant="title" accessibilityRole="header" style={styles.center}>
      {title}
    </Text>
    {body ? (
      <Text color="textMuted" style={styles.center}>
        {body}
      </Text>
    ) : null}
  </View>
));
NotesEmptyState.displayName = 'NotesEmptyState';
