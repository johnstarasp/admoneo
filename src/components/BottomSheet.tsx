import type { ReactElement } from 'react';
import {
  Modal,
  Pressable as RNPressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { GestureDetector, GestureHandlerRootView, type ComposedGesture, type PanGesture } from 'react-native-gesture-handler';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { scrim, useTheme } from '@/theme';

import { styles } from './BottomSheet.styles';
import { SHEET_EDGES } from './constants';
import { Pressable } from './Pressable';
import { Text } from './Text';

type BottomSheetProps = {
  visible: boolean;
  testID: string;
  title: string;
  /** The header's button (Done, Cancel); it closes the sheet. */
  actionLabel: string;
  onClose: () => void;
  /** Slide, or fade with Reduce Motion. */
  animationType: 'slide' | 'fade';
  /** Drags the sheet down from its handle and header. */
  headerGesture: PanGesture;
  /** Scrolls the list, and drags the sheet down once the list is at its top. */
  listGesture: ComposedGesture;
  /** Moves the sheet with the drag. */
  sheetStyle: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
  onSheetLayout: (e: LayoutChangeEvent) => void;
  /** The rows: one list. */
  children: ReactElement;
};

/**
 * A sheet from the bottom over a dimmed screen (iOS and Android): as tall as its rows, at most 75% of the screen, with
 * a grab handle on top. The header and its button stay put; tapping the dimmed area, Back, or dragging it down closes it.
 */
export const BottomSheet = ({
  visible,
  testID,
  title,
  actionLabel,
  onClose,
  animationType,
  headerGesture,
  listGesture,
  sheetStyle,
  onSheetLayout,
  children,
}: BottomSheetProps) => {
  const { colors } = useTheme();
  return (
    <Modal
      testID="sheet-modal"
      visible={visible}
      transparent
      animationType={animationType}
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}>
      {/* A modal is its own root: gestures inside it need their own gesture root. */}
      <GestureHandlerRootView style={styles.root}>
        <RNPressable
          testID="sheet-backdrop"
          onPress={onClose}
          accessible={false}
          importantForAccessibility="no"
          style={[StyleSheet.absoluteFill, { backgroundColor: scrim }]}
        />
        <Animated.View
          testID={testID}
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
          onLayout={onSheetLayout}
          style={[styles.sheet, { backgroundColor: colors.background }, sheetStyle]}>
          {/* Measures its own bottom edge: the screen's insets include the tab bar the sheet covers. */}
          <SafeAreaView testID={`${testID}-body`} edges={SHEET_EDGES} style={styles.safe}>
            <GestureDetector gesture={headerGesture}>
              <View>
                <View
                  testID="sheet-handle"
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={[styles.handle, { backgroundColor: colors.separator }]}
                />
                <View style={styles.header}>
                  <Text variant="headline" accessibilityRole="header" style={styles.title}>
                    {title}
                  </Text>
                  <Pressable onPress={onClose} accessibilityLabel={actionLabel} style={styles.action}>
                    <Text variant="body" color="tint">
                      {actionLabel}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </GestureDetector>
            <GestureDetector gesture={listGesture}>{children}</GestureDetector>
          </SafeAreaView>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
};
