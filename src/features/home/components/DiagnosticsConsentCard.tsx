import { memo } from 'react';
import { View } from 'react-native';

import { Card } from '@/components/Card';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';

import { styles } from './DiagnosticsConsentCard.styles';

/** One-time, small ask on Home: share anonymous usage and crash reports? Either answer hides it for good. */
export const DiagnosticsConsentCard = memo(({
  onAnswer,
}: {
  onAnswer: (granted: boolean) => void;
}) => {
  const t = useT();
  const { colors } = useTheme();
  return (
    <Card style={styles.card}>
      <View style={styles.text}>
        <Text variant="headline" accessibilityRole="header">
          {t('consent.title')}
        </Text>
        <Text variant="callout" color="textMuted">
          {t('consent.body')}
        </Text>
      </View>
      <View style={styles.actions}>
        <Pressable onPress={() => onAnswer(false)} accessibilityLabel={t('consent.no')} style={styles.button}>
          <Text variant="headline" color="textMuted">
            {t('consent.no')}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => onAnswer(true)}
          accessibilityLabel={t('consent.yes')}
          style={[styles.button, { backgroundColor: colors.tint }]}>
          <Text variant="headline" color="onTint">
            {t('consent.yes')}
          </Text>
        </Pressable>
      </View>
    </Card>
  );
});
DiagnosticsConsentCard.displayName = 'DiagnosticsConsentCard';

