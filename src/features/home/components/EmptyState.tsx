import { memo } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';

import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import { styles } from './EmptyState.styles';

type EmptyStateProps = {
  onAdd: () => void;
  /** The badge's slow idle float, from useIdleFloat. */
  illustrationStyle?: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
  /**
   * A card shows above (the consent ask, the sign-in nudge). At large text the state then starts right under it and
   * leaves out the badge, so "All clear" is still on a small phone's first screen. Default text sizes keep the layout.
   */
  compact?: boolean;
};

/** Friendly empty Home: a floating check badge, the All clear title and a prominent Add. */
export const EmptyState = memo(({ onAdd, illustrationStyle, compact = false }: EmptyStateProps) => {
  const t = useT();
  const { colors } = useTheme();
  const { isLarge } = useTextScale();
  const tight = compact && isLarge;
  return (
    <View testID="home-empty-state" style={[styles.container, tight && styles.compact]}>
      {tight ? null : (
        <Animated.View
          testID="empty-illustration"
          style={[styles.badge, { backgroundColor: colors.heroAction }, illustrationStyle]}>
          <Icon name="check" size={34} color="onHero" />
        </Animated.View>
      )}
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

