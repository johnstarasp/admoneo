import { StyleSheet } from 'react-native';

import { space } from '@/theme';

export const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, gap: space.md },
  rowLarge: { flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', gap: 2 },
  value: { flexShrink: 1, textAlign: 'right' },
});
