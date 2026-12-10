import { View } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useTheme, type ColorRole } from '@/theme';

import { styles } from './ReminderRow.styles';

type SwipeActionProps = {
  icon: IconName;
  label: string;
  bg: ColorRole;
  onPress?: () => void;
  /** False: the icon only (large text), the label stays for assistive tech. */
  showLabel?: boolean;
};

/** One coloured action revealed behind a swiped reminder row. Without `onPress` it is only a visual. */
export const SwipeAction = ({ icon, label, bg, onPress, showLabel = true }: SwipeActionProps) => {
  const { colors } = useTheme();
  const content = (
    <>
      <Icon name={icon} size={20} color="onTint" />
      {/* Fixed-width action: a long (Greek) label shrinks a little at large text sizes instead of truncating. */}
      {showLabel ? (
        <Text variant="caption" color="onTint" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {label}
        </Text>
      ) : null}
    </>
  );
  if (!onPress) {
    return <View style={[styles.action, { backgroundColor: colors[bg] }]}>{content}</View>;
  }
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} style={[styles.action, { backgroundColor: colors[bg] }]}>
      {content}
    </Pressable>
  );
};
