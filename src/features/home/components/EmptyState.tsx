import { memo } from 'react';
import { View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';

import { styles } from './EmptyState.styles';

/** Friendly, illustration-free empty Home with a prominent Add. */
export const EmptyState = memo(({ onAdd }: { onAdd: () => void }) => {
  const t = useT();
  const { colors } = useTheme();
  return (
    <View style={styles.container}>
      <View style={[styles.badge, { backgroundColor: colors.heroAction }]}>
        <Icon name="check" size={34} color="onHero" />
      </View>
      <Text variant="title" accessibilityRole="header" style={styles.center}>
        {t('home.emptyTitle')}
      </Text>
      <Text color="textMuted" style={[styles.center, styles.body]}>
        {t('home.emptyBody')}
      </Text>
      <Pressable
        onPress={onAdd}
        accessibilityLabel={t('a11y.addReminder')}
        style={[styles.add, { backgroundColor: colors.tint }]}>
        <Icon name="plus" size={20} color="onTint" />
        <Text variant="headline" color="onTint">
          {t('home.emptyAction')}
        </Text>
      </Pressable>
    </View>
  );
});
EmptyState.displayName = 'EmptyState';

