import { memo } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import type { AnimatedStyle } from 'react-native-reanimated';

import { EmptyIllustration } from '@/components/delight/EmptyIllustration';
import { Text } from '@/components/Text';

import { styles } from './NotesEmptyState.styles';

type NotesEmptyStateProps = {
  title: string;
  body: string | null;
  /** The illustration's slow idle float, from useIdleFloat. */
  illustrationStyle?: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
};

/** Nothing to show: no notes yet, nothing in this filter, or no search matches. */
export const NotesEmptyState = memo(({ title, body, illustrationStyle }: NotesEmptyStateProps) => (
  <View style={styles.container}>
    <EmptyIllustration icon="note" floatStyle={illustrationStyle} />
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
