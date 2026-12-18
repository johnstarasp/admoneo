import { Pressable, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, ReduceMotion } from 'react-native-reanimated';

import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { motion, useTheme } from '@/theme';

import { styles } from './UndoBar.styles';

type UndoBarProps = {
  /** "5 deleted"; null draws nothing. */
  message: string | null;
  onUndo: () => void;
  /** Distance from the screen's bottom edge. */
  bottom: number;
};

const ENTER = FadeInDown.duration(motion.normal).reduceMotion(ReduceMotion.System);
const EXIT = FadeOut.duration(motion.fast).reduceMotion(ReduceMotion.System);

/** What a bulk action did, with Undo, for a few seconds after it. */
export const UndoBar = ({ message, onUndo, bottom }: UndoBarProps) => {
  const t = useT();
  const { colors } = useTheme();
  if (message === null) return null;
  return (
    <Animated.View entering={ENTER} exiting={EXIT} style={[styles.bar, { bottom, backgroundColor: colors.text }]}>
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
