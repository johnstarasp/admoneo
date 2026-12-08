import { View } from 'react-native';

import { Card } from '@/components/Card';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';

import { styles } from './NameCard.styles';

/**
 * "What does Admoneo mean?" — a dictionary-style entry for the Latin word, with a playful line that
 * changes on each tap. VoiceOver / TalkBack read it as one button.
 */
type NameCardProps = { quote: string; onNext: () => void };

export const NameCard = ({ quote, onNext }: NameCardProps) => {
  const t = useT();
  const { colors } = useTheme();
  const word = t('settings.name.word');
  const kind = t('settings.name.kind');
  const senses = t('settings.name.senses');

  return (
    <Pressable
      onPress={onNext}
      accessibilityRole="button"
      accessibilityLabel={`${word}, ${kind}. ${senses} ${quote}`}
      accessibilityHint={t('settings.name.a11yHint')}>
      <Card style={styles.card}>
        <View style={styles.head}>
          <Text variant="title" color="tint">
            {word}
          </Text>
          <Text variant="body" color="textMuted" style={styles.pron}>
            {t('settings.name.pron')}
          </Text>
          <Text variant="caption" color="textMuted" style={styles.kind}>
            {kind}
          </Text>
        </View>
        <View style={[styles.rule, { backgroundColor: colors.separator }]} />
        <Text variant="body">{senses}</Text>
        <Text variant="callout" color="textMuted" accessibilityLiveRegion="polite">
          “{quote}”
        </Text>
        <Text variant="caption" color="tint" style={styles.next}>
          {t('settings.name.next')} ›
        </Text>
      </Card>
    </Pressable>
  );
};
