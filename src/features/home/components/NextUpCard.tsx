import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn, type AnimatedStyle } from 'react-native-reanimated';

import type { useCheckDraw } from '@/components/delight/use-check-draw';
import { Icon, type IconName } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { motion, useTheme } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import { CountdownContainer } from './CountdownContainer';
import { HeroButton } from './HeroButton';
import { styles } from './NextUpCard.styles';

type NextUpCardProps = {
  /** Changes with the occurrence, so a new one fades in. */
  cardKey: string;
  title: string;
  icon: IconName;
  /** "Next up · Alarm". */
  label: string;
  /** "Snoozed 2×", or null. */
  snoozedText: string | null;
  time: string;
  fireAt: number;
  a11yLabel: string;
  snoozeLabel: string;
  /** Done was tapped: its check draws itself and the content fades before the data changes. */
  checking: boolean;
  checkProps: ReturnType<typeof useCheckDraw>['checkProps'];
  contentStyle: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
  onOpen: () => void;
  onDone: () => void;
  onSnooze: () => void;
  onEdit: () => void;
};

/** The "Next up" hero: tinted card, live countdown, Done / +N min / Edit. */
export const NextUpCard = ({
  cardKey,
  title,
  icon,
  label,
  snoozedText,
  time,
  fireAt,
  a11yLabel,
  snoozeLabel,
  checking,
  checkProps,
  contentStyle,
  onOpen,
  onDone,
  onSnooze,
  onEdit,
}: NextUpCardProps) => {
  const t = useT();
  const { colors, shadows } = useTheme();
  const { isEnlarged, isLarge } = useTextScale();
  return (
    <Animated.View
      key={cardKey}
      entering={FadeIn.duration(motion.normal)}
      style={[styles.card, { backgroundColor: colors.heroBackground }, shadows.floating]}>
      <Animated.View style={[styles.content, contentStyle]}>
        <Pressable
          onPress={onOpen}
          accessibilityRole="button"
          accessibilityLabel={a11yLabel}
          accessibilityHint={t('a11y.openReminder')}
          style={styles.body}>
          <View style={styles.labelRow}>
            <View style={styles.label}>
              <Icon name={icon} size={15} color="onHero" />
              <Text variant="overline" color="onHero" numberOfLines={isLarge ? undefined : 1} style={styles.shrink}>
                {label}
              </Text>
            </View>
            {snoozedText ? (
              <Text variant="caption" color="onHeroMuted">
                {snoozedText}
              </Text>
            ) : null}
          </View>
          <Text variant="title" color="onHero" numberOfLines={isLarge ? 4 : isEnlarged ? 3 : 2}>
            {title}
          </Text>
        </Pressable>
        <View style={styles.timeRow}>
          <CountdownContainer target={fireAt} />
          <Text variant="headline" color="onHeroMuted" style={styles.tabular}>
            {time}
          </Text>
        </View>
        <View testID="next-up-actions" style={[styles.actions, isLarge && styles.actionsLarge]}>
          <HeroButton
            label={t('actions.done')}
            icon="check"
            primary
            checking={checking}
            checkProps={checkProps}
            onPress={onDone}
          />
          <HeroButton label={snoozeLabel} onPress={onSnooze} />
          <HeroButton label={t('actions.edit')} onPress={onEdit} />
        </View>
      </Animated.View>
    </Animated.View>
  );
};
