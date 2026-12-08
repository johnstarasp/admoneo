import { StyleSheet } from 'react-native';

import { space } from '@/theme';

import { BUTTON_HEIGHT, DISABLED_OPACITY } from './constants';

export const styles = StyleSheet.create({
  status: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  statusText: { flex: 1 },
  buttons: { gap: space.sm },
  appleButton: { width: '100%' },
  row: { justifyContent: 'center', minHeight: BUTTON_HEIGHT },
  disabled: { opacity: DISABLED_OPACITY },
  separator: { height: StyleSheet.hairlineWidth },
});
