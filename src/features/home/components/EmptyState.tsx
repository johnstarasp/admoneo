import { memo } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';

import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';

import { styles } from './EmptyState.styles';

type EmptyStateProps = {
  onAdd: () => void;
  /** The badge's slow idle float, from useIdleFloat. */
  illustrationStyle?: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
};

/** Friendly empty Home: a floating check badge and a prominent Add. */
export const EmptyState = memo(({ onAdd, illustrationStyle }: EmptyStateProps) => {
  const t = useT();
  const { colors } = useTheme();
  return (
    <View style={styles.container}>
      <Animated.View testID="empty-illustration" style={[styles.badge, { backgroundColor: colors.heroAction }, illustrationStyle]}>
        <Icon name="check" size={34} color="onHero" />
      </Animated.View>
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

