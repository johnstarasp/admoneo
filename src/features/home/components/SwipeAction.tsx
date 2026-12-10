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
  /** Only for one with `onPress`. */
  testID?: string;
};

/**
 * One coloured action revealed behind a swiped row. Without `onPress` it is only a visual (a full swipe does the
 * action): hidden from VoiceOver / TalkBack, which reach the action through the row's accessibility actions.
 */
export const SwipeAction = ({ icon, label, bg, onPress, showLabel = true, testID }: SwipeActionProps) => {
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
    return (
      <View
        style={[styles.action, { backgroundColor: colors[bg] }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        {content}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityLabel={label}
      style={[styles.action, { backgroundColor: colors[bg] }]}>
      {content}
    </Pressable>
  );
};
