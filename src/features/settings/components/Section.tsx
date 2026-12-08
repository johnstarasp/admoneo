import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Card } from '@/components/Card';
import { Text } from '@/components/Text';

import { styles } from '../SettingsScreen.styles';

type SectionProps = { title: string; children: ReactNode };

/** A titled Settings card. */
export const Section = ({ title, children }: SectionProps) => (
  <View style={styles.section}>
    <Text variant="overline" color="textMuted" accessibilityRole="header">
      {title}
    </Text>
    <Card style={styles.card}>{children}</Card>
  </View>
);
