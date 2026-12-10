import { AnimatedCheck } from '@/components/delight/AnimatedCheck';
import type { useCheckDraw } from '@/components/delight/use-check-draw';
import { Icon, type IconName } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useTheme, type ColorRole } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import { HERO_ICON_SIZE } from './constants';
import { styles } from './NextUpCard.styles';

type HeroButtonProps = {
  label: string;
  icon?: IconName;
  primary?: boolean;
  /** Done was tapped: the icon is replaced by a check that draws itself. */
  checking?: boolean;
  checkProps?: ReturnType<typeof useCheckDraw>['checkProps'];
  onPress: () => void;
};

/** A pill button on the Next up card; the primary one is filled. */
export const HeroButton = ({ label, icon, primary, checking, checkProps, onPress }: HeroButtonProps) => {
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
      {checking && checkProps ? (
        <AnimatedCheck size={HERO_ICON_SIZE} color={colors[fg]} checkProps={checkProps} testID="next-up-check-draw" />
      ) : icon ? (
        <Icon name={icon} size={HERO_ICON_SIZE} color={fg} />
      ) : null}
      <Text variant="headline" color={fg}>
        {label}
      </Text>
    </Pressable>
  );
};
