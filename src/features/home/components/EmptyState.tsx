import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { radii, space, useTheme } from '@/theme';

/** Friendly, illustration-free empty Home with a prominent Add. */
export const EmptyState = memo(function EmptyState({ onAdd }: { onAdd: () => void }) {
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

const styles = StyleSheet.create({
  container: { alignItems: 'center', paddingTop: space.xxl * 2, paddingHorizontal: space.xl, gap: space.md },
  badge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  center: { textAlign: 'center' },
  body: { maxWidth: 320 },
  add: {
    marginTop: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 50,
    paddingHorizontal: space.xl,
    borderRadius: radii.pill,
  },
});
