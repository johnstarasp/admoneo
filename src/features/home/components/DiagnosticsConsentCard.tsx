import { memo } from 'react';
import { View } from 'react-native';

import { Card } from '@/components/Card';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import { CONSENT_ANSWER_LINES_LARGE, CONSENT_ANSWER_MIN_SCALE, CONSENT_TEXT_SCALE_CAP_LARGE } from './constants';
import { styles } from './DiagnosticsConsentCard.styles';

/**
 * One-time, small ask on Home: share anonymous usage and crash reports? Either answer hides it for good.
 *
 * Large text: a compact card, so it never fills a small phone's first screen. Its texts grow up to
 * CONSENT_TEXT_SCALE_CAP_LARGE, the explanation is the short one (still what is shared, what never is, and where to
 * change it), and the two answers share a row in equal halves (a long label wraps, then shrinks to fit).
 */
export const DiagnosticsConsentCard = memo(({
  onAnswer,
}: {
  onAnswer: (granted: boolean) => void;
}) => {
  const t = useT();
  const { colors } = useTheme();
  const { isLarge } = useTextScale();
  const cap = isLarge ? CONSENT_TEXT_SCALE_CAP_LARGE : undefined;
  const answerFit = isLarge
    ? { numberOfLines: CONSENT_ANSWER_LINES_LARGE, adjustsFontSizeToFit: true, minimumFontScale: CONSENT_ANSWER_MIN_SCALE }
    : {};
  return (
    <Card style={styles.card}>
      <View style={styles.text}>
        <Text variant="headline" accessibilityRole="header" maxFontSizeMultiplier={cap}>
          {t('consent.title')}
        </Text>
        <Text variant="callout" color="textMuted" maxFontSizeMultiplier={cap}>
          {t(isLarge ? 'consent.bodyShort' : 'consent.body')}
        </Text>
      </View>
      <View testID="consent-actions" style={[styles.actions, isLarge && styles.actionsLarge]}>
        <Pressable
          onPress={() => onAnswer(false)}
          accessibilityLabel={t('consent.no')}
          style={[styles.button, isLarge && styles.buttonLarge]}>
          <Text variant="headline" color="textMuted" maxFontSizeMultiplier={cap} style={styles.answer} {...answerFit}>
            {t('consent.no')}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => onAnswer(true)}
          accessibilityLabel={t('consent.yes')}
          style={[styles.button, isLarge && styles.buttonLarge, { backgroundColor: colors.tint }]}>
          <Text variant="headline" color="onTint" maxFontSizeMultiplier={cap} style={styles.answer} {...answerFit}>
            {t('consent.yes')}
          </Text>
        </Pressable>
      </View>
    </Card>
  );
});
DiagnosticsConsentCard.displayName = 'DiagnosticsConsentCard';
