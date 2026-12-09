import { StyleSheet } from 'react-native';

import { space } from '@/theme';

export const styles = StyleSheet.create({
  editor: { gap: space.xs },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, alignSelf: 'flex-start' },
  done: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.xs },
  untick: { alignSelf: 'flex-start', justifyContent: 'center' },
});
