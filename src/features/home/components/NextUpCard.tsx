import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { HomeItem } from '@/domain/home';
import { useT } from '@/i18n';
import { formatCountdownTarget } from '@/i18n/format';
import { useNow } from '@/hooks/use-now';
import { useLocale } from '@/i18n/use-locale';
import { motion, radii, space, useTheme, type ColorRole } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import { alertIcon, joinMeta } from '../format';
import { Countdown } from './Countdown';

type Props = {
  item: HomeItem;
  onOpen: (item: HomeItem) => void;
  onDone: (occId: string) => void;
  onSnooze: (occId: string) => void;
  onEdit: (reminderId: string) => void;
};

function HeroButton({
  label,
  icon,
  primary,
  onPress,
}: {
  label: string;
  icon?: IconName;
  primary?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const { isLarge } = useTextScale();
  const fg: ColorRole = primary ? 'heroBackground' : 'onHero';
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      style={[
        styles.button,
        isLarge && styles.buttonLarge,
        { backgroundColor: primary ? colors.onHero : colors.heroAction },
      ]}>
      {icon ? <Icon name={icon} size={16} color={fg} /> : null}
      <Text variant="headline" color={fg}>
        {label}
      </Text>
    </Pressable>
  );
}

/** The "Next up" hero: tinted card, live countdown, Done / +N min / Edit. */
export const NextUpCard = memo(function NextUpCard({ item, onOpen, onDone, onSnooze, onEdit }: Props) {
  const t = useT();
  const { lang, uses24h } = useLocale();
  const { colors, shadows } = useTheme();
  const { isEnlarged, isLarge } = useTextScale();
  const { reminder, occurrence } = item;
  const now = useNow(60_000);
  const time = formatCountdownTarget(occurrence.fireAt, now, lang, uses24h);

  return (
    <Animated.View
      key={occurrence.id}
      entering={FadeIn.duration(motion.normal)}
      style={[styles.card, { backgroundColor: colors.heroBackground }, shadows.floating]}>
      <Pressable
        onPress={() => onOpen(item)}
        accessibilityRole="button"
        accessibilityLabel={t('a11y.nextUp', { title: reminder.title, time })}
        accessibilityHint={t('a11y.openReminder')}
        style={styles.body}>
        <View style={styles.labelRow}>
          <View style={styles.label}>
            <Icon name={alertIcon(reminder.alertMode)} size={15} color="onHero" />
            <Text variant="overline" color="onHero" numberOfLines={isLarge ? undefined : 1} style={styles.shrink}>
              {joinMeta([t('home.nextUp'), t(`home.alertKind.${reminder.alertMode}`)])}
            </Text>
          </View>
          {occurrence.snoozeCount > 0 ? (
            <Text variant="caption" color="onHeroMuted">
              {t('edit.snoozedCount', { count: occurrence.snoozeCount })}
            </Text>
          ) : null}
        </View>
        <Text variant="title" color="onHero" numberOfLines={isLarge ? 4 : isEnlarged ? 3 : 2}>
          {reminder.title}
        </Text>
      </Pressable>
      <View style={styles.timeRow}>
        <Countdown target={occurrence.fireAt} />
        <Text variant="headline" color="onHeroMuted" style={styles.tabular}>
          {time}
        </Text>
      </View>
      <View testID="next-up-actions" style={[styles.actions, isLarge && styles.actionsLarge]}>
        <HeroButton label={t('actions.done')} icon="check" primary onPress={() => onDone(occurrence.id)} />
        <HeroButton
          label={t('actions.plusMinutes', { count: reminder.snoozeMinutes })}
          onPress={() => onSnooze(occurrence.id)}
        />
        <HeroButton label={t('actions.edit')} onPress={() => onEdit(reminder.id)} />
      </View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  card: { borderRadius: radii.lg, padding: space.xl, gap: space.xs, marginTop: space.lg },
  body: { gap: space.sm },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  label: { flexDirection: 'row', alignItems: 'center', gap: space.xs + 2, flexShrink: 1 },
  shrink: { flexShrink: 1 },
  timeRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: space.sm },
  tabular: { fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.md },
  // Large text: one full-width button per line instead of a ragged wrap.
  actionsLarge: { flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'stretch' },
  buttonLarge: { justifyContent: 'center', paddingVertical: space.sm },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs + 2,
    minHeight: 44,
    paddingHorizontal: space.lg + 2,
    borderRadius: radii.pill,
  },
});
