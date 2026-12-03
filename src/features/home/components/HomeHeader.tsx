import { memo, useRef, type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { setHeaderMarkRect, useHeaderMarkRevealed } from '@/components/launch/launch-store';
import { LogoTile } from '@/components/launch/LogoTile';
import { getLaunchVariant } from '@/components/launch/variant';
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

/** Launch variant B (prototype): the launch logo lands here and stays as a small brand mark. */
const SHOW_MARK = getLaunchVariant() === 'B';
export const HEADER_MARK_SIZE = 28;

function HeaderMark() {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const revealed = useHeaderMarkRevealed();
  return (
    <View
      ref={ref}
      onLayout={() =>
        ref.current?.measureInWindow((x, y, width, height) => setHeaderMarkRect({ x, y, width, height }))
      }
      style={[styles.mark, { opacity: revealed ? 1 : 0 }]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <LogoTile size={HEADER_MARK_SIZE} idPrefix="headerMark" />
    </View>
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
        <View style={styles.titleRow}>
          {SHOW_MARK ? <HeaderMark /> : null}
          <Text
            variant="largeTitle"
            accessibilityRole="header"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={styles.title}
          >
            {t('home.title')}
          </Text>
        </View>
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
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flexShrink: 1 },
  mark: { width: HEADER_MARK_SIZE, height: HEADER_MARK_SIZE },
  buttons: { flexDirection: 'row', gap: space.sm, paddingTop: space.xs },
  button: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
