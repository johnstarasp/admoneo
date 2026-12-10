import type { ReactElement } from 'react';
import {
  Modal,
  Pressable as RNPressable,
  StyleSheet,
  View,
  type DimensionValue,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { GestureDetector, GestureHandlerRootView, type ComposedGesture, type PanGesture } from 'react-native-gesture-handler';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

import { styles } from './BottomSheet.styles';
import { SHEET_EDGES } from './constants';
import { Pressable } from './Pressable';
import { Text } from './Text';

type BottomSheetProps = {
  visible: boolean;
  testID: string;
  title: string;
  /** The title wraps to this many lines; leave out for no limit. */
  titleLines?: number;
  /** A line (or more) under the title, such as what the sheet is about. */
  subtitle?: ReactElement | null;
  /** The header's button (Done, Cancel); it closes the sheet. Leave out for none (a footer Cancel instead). */
  actionLabel?: string;
  /** A hairline under the header. */
  divided?: boolean;
  /** Under the list, outside it: a Cancel button. */
  footer?: ReactElement | null;
  onClose: () => void;
  /** iOS: the modal has gone (the sheet has finished sliding away). */
  onDismiss?: () => void;
  /** The sheet's cap, as a share of the screen; 75% when left out. */
  maxHeight?: DimensionValue;
  /** The dim over the whole screen: there at once on open, fading out with the closing panel. */
  scrimStyle: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
  /** Drags the sheet down from its handle and header. */
  headerGesture: PanGesture;
  /** Scrolls the list, and drags the sheet down once the list is at its top. */
  listGesture: ComposedGesture;
  /** Slides the sheet in and out, and moves it with the drag. */
  sheetStyle: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
  onSheetLayout: (e: LayoutChangeEvent) => void;
  /** The rows: one list. */
  children: ReactElement;
};

/**
 * A sheet from the bottom over a dimmed screen (iOS and Android): as tall as its rows, at most 75% of the screen, with
 * a grab handle on top. The header (title, an optional subtitle and button) and an optional footer stay put; tapping
 * the dimmed area, Back, or dragging it down closes it.
 */
export const BottomSheet = ({
  visible,
  testID,
  title,
  titleLines,
  subtitle,
  actionLabel,
  divided = false,
  footer,
  onClose,
  onDismiss,
  maxHeight,
  scrimStyle,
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
      // The modal itself does not animate: the dim covers the screen at once and only the panel slides.
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
      onDismiss={onDismiss}>
      {/* A modal is its own root: gestures inside it need their own gesture root. */}
      <GestureHandlerRootView style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }, scrimStyle]}>
          <RNPressable
            testID="sheet-backdrop"
            onPress={onClose}
            accessible={false}
            importantForAccessibility="no"
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
        <Animated.View
          testID={testID}
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
          onLayout={onSheetLayout}
          style={[styles.sheet, { backgroundColor: colors.background }, maxHeight ? { maxHeight } : null, sheetStyle]}>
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
                  <View style={styles.heading}>
                    <Text variant="headline" accessibilityRole="header" numberOfLines={titleLines}>
                      {title}
                    </Text>
                    {subtitle}
                  </View>
                  {actionLabel ? (
                    <Pressable onPress={onClose} accessibilityLabel={actionLabel} style={styles.action}>
                      <Text variant="body" color="tint">
                        {actionLabel}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
                {divided ? (
                  <View
                    testID="sheet-divider"
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    style={[styles.divider, { backgroundColor: colors.separator }]}
                  />
                ) : null}
              </View>
            </GestureDetector>
            <GestureDetector gesture={listGesture}>{children}</GestureDetector>
            {footer}
          </SafeAreaView>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
};
