import { View } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';

import { styles } from './SavedBanner.styles';

type SavedBannerProps = {
  /** "Saved: Call mom · Tomorrow 6:00 PM"; null draws nothing. */
  message: string | null;
  /** Distance from the screen's bottom edge (above the Add button). */
  bottom: number;
};

/** A short confirmation over Home after Siri adds a reminder. Never takes a touch. */
export const SavedBanner = ({ message, bottom }: SavedBannerProps) => {
  const { colors } = useTheme();
  if (message === null) return null;
  return (
    <View pointerEvents="none" style={[styles.anchor, { bottom }]}>
      <View
        accessible
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={[styles.pill, { backgroundColor: colors.text }]}>
        <Text variant="body" style={{ color: colors.background }} numberOfLines={2}>
          {message}
        </Text>
      </View>
    </View>
  );
};
