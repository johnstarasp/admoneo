import { Icon, type IconName } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useTheme, type ColorRole } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import { styles } from './NextUpCard.styles';

type HeroButtonProps = { label: string; icon?: IconName; primary?: boolean; onPress: () => void };

/** A pill button on the Next up card; the primary one is filled. */
export const HeroButton = ({ label, icon, primary, onPress }: HeroButtonProps) => {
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
};
