import type { ComponentRef, Ref } from 'react';
import {
  Modal,
  Text as RNText,
  Pressable as RNPressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';

import { NO_SCROLL_BARS, scrim, useTheme } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import type { PromptDialogButtonSpec } from './prompt-dialog-button';
import { styles } from './PromptDialog.styles';
import { PromptDialogButton } from './PromptDialogButton';
import { Text } from './Text';

type PromptDialogProps = {
  /** Whether the modal is up (it stays up while the card fades out). */
  visible: boolean;
  /** The card's; the modal is `<testID>-modal`, the dim `<testID>-scrim`, the buttons' row `<testID>-buttons`. */
  testID: string;
  title: string;
  message?: string;
  /** In reading order, Cancel first: side by side it sits on the left; stacked (large text) it goes last. */
  buttons: PromptDialogButtonSpec[];
  /** Back, and a tap on the dim. */
  onRequestClose: () => void;
  /** iOS: the modal has gone. */
  onDismiss: () => void;
  /** The modal is up: the container moves the screen reader to the title. */
  onShow?: () => void;
  titleRef?: Ref<ComponentRef<typeof RNText>>;
  /** Fades and grows the card in and out. */
  cardStyle: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
  /** The dim: there at once, fading out with the card. */
  scrimStyle: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
};

/**
 * The app's confirm or notice, in place of the phone's alert: a centered card in the card colour over a dimmed screen,
 * with a title, an optional message and its buttons side by side (stacked at large text).
 */
export const PromptDialog = ({
  visible,
  testID,
  title,
  message,
  buttons,
  onRequestClose,
  onDismiss,
  onShow,
  titleRef,
  cardStyle,
  scrimStyle,
}: PromptDialogProps) => {
  const { colors } = useTheme();
  const { isLarge } = useTextScale();
  const shown = isLarge ? [...buttons].reverse() : buttons;
  return (
    <Modal
      testID={`${testID}-modal`}
      visible={visible}
      transparent
      // The modal itself does not animate: the dim is there at once, the card fades in.
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onRequestClose}
      onDismiss={onDismiss}
      onShow={onShow}>
      <View style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: scrim }, scrimStyle]}>
          <RNPressable
            testID={`${testID}-scrim`}
            onPress={onRequestClose}
            accessible={false}
            importantForAccessibility="no"
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
        <Animated.View
          testID={testID}
          accessibilityViewIsModal
          onAccessibilityEscape={onRequestClose}
          style={[styles.card, { backgroundColor: colors.card }, cardStyle]}>
          <ScrollView {...NO_SCROLL_BARS} style={styles.texts} contentContainerStyle={styles.textsContent}>
            <Text ref={titleRef} variant="headline" accessibilityRole="header" style={styles.centered}>
              {title}
            </Text>
            {message ? (
              <Text variant="body" color="textMuted" style={styles.centered}>
                {message}
              </Text>
            ) : null}
          </ScrollView>
          <View testID={`${testID}-buttons`} style={isLarge ? styles.column : styles.row}>
            {shown.map((b) => (
              <PromptDialogButton key={b.testID} {...b} inRow={!isLarge} />
            ))}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};
