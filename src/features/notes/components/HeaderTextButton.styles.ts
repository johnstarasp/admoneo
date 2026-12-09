import { StyleSheet } from 'react-native';

import { HEADER_BUTTON_DISABLED_OPACITY } from '../constants';

export const styles = StyleSheet.create({
  button: { justifyContent: 'center' },
  disabled: { opacity: HEADER_BUTTON_DISABLED_OPACITY },
});
