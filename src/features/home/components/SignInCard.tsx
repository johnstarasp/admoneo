import { memo } from 'react';
import { View } from 'react-native';

import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import { styles } from './SignInCard.styles';

/** Home's dismissible "Back up your reminders" nudge (spec §7.3). Sign in opens Settings → Account. */
export const SignInCard = memo(({
  onSignIn,
  onDismiss,
}: {
  onSignIn: () => void;
  onDismiss: () => void;
}) => {
  const t = useT();
  const { colors } = useTheme();
  const { isLarge } = useTextScale();
  return (
    <Card style={styles.card}>
      <View style={styles.top}>
        <View style={styles.text}>
          <Text variant="headline" accessibilityRole="header">
            {t('signInCard.title')}
          </Text>
          {isLarge ? null : (
            <Text variant="callout" color="textMuted">
              {t('signInCard.body')}
            </Text>
          )}
        </View>
        <Pressable onPress={onDismiss} accessibilityLabel={t('signInCard.dismiss')} style={styles.close}>
          <Icon name="close" size={17} color="textMuted" />
        </Pressable>
      </View>
      <View testID="sign-in-actions" style={[styles.actions, isLarge && styles.actionsLarge]}>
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
SignInCard.displayName = 'SignInCard';

