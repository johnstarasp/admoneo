import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';

import { UNDO_ENTER, UNDO_EXIT } from './transitions';
import { styles } from './UndoBar.styles';

type UndoBarProps = {
  /** "5 deleted"; null draws nothing. */
  message: string | null;
  onUndo: () => void;
  /** Distance from the screen's bottom edge. */
  bottom: number;
};

/** What a bulk action did, with Undo, for a few seconds after it. */
export const UndoBar = ({ message, onUndo, bottom }: UndoBarProps) => {
  const t = useT();
  const { colors } = useTheme();
  if (message === null) return null;
  return (
    <Animated.View entering={UNDO_ENTER} exiting={UNDO_EXIT} style={[styles.bar, { bottom, backgroundColor: colors.text }]}>
      <View style={styles.message} accessible accessibilityLiveRegion="polite" accessibilityRole="alert">
        <Text variant="body" style={{ color: colors.background }} numberOfLines={2}>
          {message}
        </Text>
      </View>
      <Pressable testID="undo-bar-undo" accessibilityRole="button" accessibilityLabel={t('selection.undo')} onPress={onUndo} style={styles.undo}>
        <Text variant="headline" style={{ color: colors.background }}>
          {t('selection.undo')}
        </Text>
      </Pressable>
    </Animated.View>
  );
};
