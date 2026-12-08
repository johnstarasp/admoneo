import { Text } from '@/components/Text';

import { styles } from '../EditReminderScreen.styles';

/** A small section label in the add / edit sheet ("When", "Alert with"). */
export const SectionLabel = ({ children }: { children: string }) => (
  <Text variant="overline" color="textMuted" style={styles.sectionLabel} accessibilityRole="header">
    {children}
  </Text>
);
