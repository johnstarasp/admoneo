import { Text } from '@/components/Text';

import { styles } from '../ReminderDetailScreen.styles';

/** A small section label on the detail screen. */
export const Label = ({ children }: { children: string }) => (
  <Text variant="overline" color="textMuted" style={styles.label} accessibilityRole="header">
    {children}
  </Text>
);
