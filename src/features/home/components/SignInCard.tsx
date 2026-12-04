import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { radii, space, useTheme } from '@/theme';

/** Home's dismissible "Back up your reminders" nudge (spec §7.3). Sign in opens Settings → Account. */
export const SignInCard = memo(function SignInCard({
  onSignIn,
  onDismiss,
}: {
  onSignIn: () => void;
  onDismiss: () => void;
}) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <Card style={styles.card}>
      <View style={styles.top}>
        <View style={styles.text}>
          <Text variant="headline" accessibilityRole="header">
            {t('signInCard.title')}
          </Text>
          <Text variant="callout" color="textMuted">
            {t('signInCard.body')}
          </Text>
        </View>
        <Pressable onPress={onDismiss} accessibilityLabel={t('signInCard.dismiss')} style={styles.close}>
          <Icon name="close" size={17} color="textMuted" />
        </Pressable>
      </View>
      <View style={styles.actions}>
        <Pressable
          onPress={onSignIn}
          accessibilityLabel={t('signInCard.signIn')}
          style={[styles.button, { backgroundColor: colors.tint }]}>
          <Text variant="headline" color="onTint">
            {t('signInCard.signIn')}
          </Text>
        </Pressable>
      </View>
    </Card>
  );
});

const styles = StyleSheet.create({
  card: { marginBottom: space.lg, gap: space.md },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  text: { flex: 1, gap: space.xs },
  close: { alignItems: 'center', justifyContent: 'center', marginTop: -space.sm, marginRight: -space.sm },
  actions: { flexDirection: 'row', justifyContent: 'flex-end' },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    borderRadius: radii.pill,
  },
});
