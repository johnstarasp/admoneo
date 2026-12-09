import type { ReactNode } from 'react';
import { Modal, Pressable as RNPressable, StyleSheet, View } from 'react-native';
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
  /** The rows: a list styled to shrink (`flexGrow: 0, flexShrink: 1`), so it scrolls once the sheet is at its cap. */
  children: ReactNode;
};

/**
 * A sheet from the bottom over a dimmed screen (iOS and Android): as tall as its rows, at most 75% of the screen.
 * The header and its button stay put; tapping the dimmed area also closes it.
 */
export const BottomSheet = ({ visible, testID, title, actionLabel, onClose, children }: BottomSheetProps) => {
  const { colors } = useTheme();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}>
      <View style={styles.root}>
        <RNPressable
          testID="sheet-backdrop"
          onPress={onClose}
          accessible={false}
          importantForAccessibility="no"
          style={[StyleSheet.absoluteFill, { backgroundColor: scrim }]}
        />
        {/* Measures its own bottom edge: the screen's insets include the tab bar the sheet covers. */}
        <SafeAreaView
          testID={testID}
          edges={SHEET_EDGES}
          accessibilityViewIsModal
          style={[styles.sheet, { backgroundColor: colors.background }]}>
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
          {children}
        </SafeAreaView>
      </View>
    </Modal>
  );
};
