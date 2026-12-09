import { StyleSheet } from 'react-native';

import { space } from '@/theme';

import { HEADER_BUTTON_DISABLED_OPACITY } from '../constants';

export const styles = StyleSheet.create({
  button: { justifyContent: 'center' },
  /** Android's header puts the title right after the left button: this keeps Cancel off "New note". */
  leadingAndroid: { marginEnd: space.lg },
  disabled: { opacity: HEADER_BUTTON_DISABLED_OPACITY },
});
