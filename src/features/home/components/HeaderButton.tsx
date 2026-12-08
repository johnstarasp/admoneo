import { Icon, type IconName } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { useTheme } from '@/theme';
import { scaledSize, useTextScale } from '@/theme/useTextScale';

import { BUTTON_SCALE_CAP, BUTTON_SIZE } from './constants';
import { styles } from './HomeHeader.styles';

type HeaderButtonProps = { icon: IconName; label: string; onPress: () => void };

/** A round card-coloured icon button in the Home header. */
export const HeaderButton = ({ icon, label, onPress }: HeaderButtonProps) => {
  const { colors, shadows } = useTheme();
  const { fontScale } = useTextScale();
  const d = scaledSize(BUTTON_SIZE, fontScale, BUTTON_SCALE_CAP);
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      style={[styles.button, { width: d, height: d, borderRadius: d / 2, backgroundColor: colors.card }, shadows.card]}>
      <Icon name={icon} size={22} color="text" />
    </Pressable>
  );
};
