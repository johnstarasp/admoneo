import { Platform, StyleSheet } from 'react-native';

import { space } from '@/theme';

export const styles = StyleSheet.create({
  /** On iOS 26 the header draws a glass pill around it: the padding keeps the word off the pill's edges. */
  button: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Platform.OS === 'ios' ? space.sm : 0,
  },
});
