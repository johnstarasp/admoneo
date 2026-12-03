import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { space, useTheme } from '@/theme';

function HeaderButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { colors, shadows } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      style={[styles.button, { backgroundColor: colors.card }, shadows.card]}>
      <Icon name={icon} size={22} color="text" />
    </Pressable>
  );
}

/** Large title + "Thu, Dec 3 · 4 today", with History and Settings buttons. */
export const HomeHeader = memo(function HomeHeader({
  subtitle,
  onHistory,
  onSettings,
}: {
  subtitle: string;
  onHistory: () => void;
  onSettings: () => void;
}) {
  const t = useT();
  return (
    <View style={styles.row}>
      <View style={styles.titles}>
        <Text variant="largeTitle" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
          {t('home.title')}
        </Text>
        <Text variant="body" color="textMuted">
          {subtitle}
        </Text>
      </View>
      <View style={styles.buttons}>
        <HeaderButton icon="clock" label={t('a11y.openHistory')} onPress={onHistory} />
        <HeaderButton icon="gear" label={t('a11y.openSettings')} onPress={onSettings} />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingTop: space.sm },
  titles: { flex: 1, paddingHorizontal: space.xs },
  buttons: { flexDirection: 'row', gap: space.sm, paddingTop: space.xs },
  button: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
