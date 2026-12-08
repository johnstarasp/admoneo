import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { haptics } from '@/features/shared/haptics';
import { useT } from '@/i18n';
import { space, useTheme } from '@/theme';

/** How many `settings.name.lineN` strings each locale has. */
export const NAME_LINES = 5;

/**
 * "What does Admoneo mean?" — a dictionary-style entry for the Latin word, with a playful line that
 * changes on each tap. VoiceOver / TalkBack read it as one button.
 */
export function NameCard() {
  const t = useT();
  const { colors } = useTheme();
  const [line, setLine] = useState(1);
  const word = t('settings.name.word');
  const kind = t('settings.name.kind');
  const senses = t('settings.name.senses');
  const quote = t(`settings.name.line${line}`);

  const next = () => {
    haptics.light();
    setLine((n) => (n % NAME_LINES) + 1);
  };

  return (
    <Pressable
      onPress={next}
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
}

const styles = StyleSheet.create({
  card: { gap: space.sm },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.sm, rowGap: space.xs },
  pron: { flexShrink: 1 },
  kind: { marginLeft: 'auto' },
  rule: { height: StyleSheet.hairlineWidth },
  next: { alignSelf: 'flex-end' },
});
