import { memo } from 'react';
import { View } from 'react-native';

import { Card } from '@/components/Card';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';

import { styles } from './NotesTipCard.styles';

/** The one-time "press and hold" tip at the top of Notes. */
export const NotesTipCard = memo(({ onDismiss }: { onDismiss: () => void }) => {
  const t = useT();
  const { colors } = useTheme();
  return (
    <Card style={styles.card}>
      <Text variant="callout">{t('notes.tip')}</Text>
      <View style={styles.actions}>
        <Pressable onPress={onDismiss} style={[styles.button, { backgroundColor: colors.tint }]}>
          <Text variant="headline" color="onTint">
            {t('notes.gotIt')}
          </Text>
        </Pressable>
      </View>
    </Card>
  );
});
NotesTipCard.displayName = 'NotesTipCard';
