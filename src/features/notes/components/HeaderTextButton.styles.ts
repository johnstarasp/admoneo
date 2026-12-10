import { StyleSheet } from 'react-native';

import { space } from '@/theme';

import { HEADER_BUTTON_DISABLED_OPACITY } from '../constants';

export const styles = StyleSheet.create({
  button: { justifyContent: 'center' },
  /** iOS 26 draws a glass pill around header items: this keeps the word off the pill's edges. */
  ios: { paddingHorizontal: space.sm },
  /** Android's header puts the title right after the left button: this keeps Cancel off "New note". */
  leadingAndroid: { marginEnd: space.lg },
  disabled: { opacity: HEADER_BUTTON_DISABLED_OPACITY },
});
