import { Platform, StyleSheet } from 'react-native';

import { space } from '@/theme';

export const styles = StyleSheet.create({
  /**
   * Centred in its 44 pt target, so iOS 26's glass pill has no empty strip beside the icon; the padding keeps
   * the icon (which grows with large text) off the pill's edge.
   */
  button: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: Platform.OS === 'ios' ? space.sm : 0 },
});
