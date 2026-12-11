import { memo } from 'react';
import { useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import type { AnimatedStyle } from 'react-native-reanimated';

import { Icon } from '@/components/Icon';
import { EmptyIllustration } from '@/components/illustrations/EmptyIllustration';
import { isShortScreen, largeTextIllustrationSize } from '@/components/illustrations/illustration-size';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import { styles } from './EmptyState.styles';

type EmptyStateProps = {
  onAdd: () => void;
  /** The illustration's slow idle float, from useIdleFloat. */
  illustrationStyle?: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
  /**
   * A card shows above (the consent ask, the sign-in nudge). At large text the state then starts right under it and
   * leaves out the illustration, so "All clear" is still on a small phone's first screen. Default text sizes keep the layout.
   * Without a card, large text starts the state higher (and the illustration draws smaller), so Add stays on screen
   * too; on a short screen (iPhone SE) large text keeps the drawing at its large-text size and leaves out the
   * description (the title and Add say enough), so the title and Add fit.
   */
  compact?: boolean;
};

/** Friendly empty Home: the floating All clear illustration (bell, check, moon), the title and a prominent Add. */
export const EmptyState = memo(({ onAdd, illustrationStyle, compact = false }: EmptyStateProps) => {
  const t = useT();
  const { colors } = useTheme();
  const { isLarge } = useTextScale();
  const { width, height } = useWindowDimensions();
  const hidden = isLarge && compact;
  const small = isLarge && !compact && isShortScreen(height);
  return (
    <View
      testID="home-empty-state"
      style={[styles.container, isLarge && styles.largeText, hidden && styles.compact, small && styles.small]}>
      {hidden ? null : (
        <EmptyIllustration kind="allClear" floatStyle={illustrationStyle} size={small ? largeTextIllustrationSize(width) : undefined} />
      )}
      <Text variant="title" accessibilityRole="header" style={styles.center}>
        {t('home.emptyTitle')}
      </Text>
      {small ? null : (
        <Text color="textMuted" style={[styles.center, styles.body]}>
          {t('home.emptyBody')}
        </Text>
      )}
      <Pressable
        onPress={onAdd}
        accessibilityLabel={t('a11y.addReminder')}
        style={[styles.add, small && styles.addSmall, { backgroundColor: colors.tint }]}>
        <Icon name="plus" size={20} color="onTint" />
        <Text variant="headline" color="onTint">
          {t('home.emptyAction')}
        </Text>
      </Pressable>
    </View>
  );
});
EmptyState.displayName = 'EmptyState';

