import { StyleSheet } from 'react-native';

import { space } from '@/theme';

export const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm },
  label: { flexShrink: 0 },
  value: { flex: 1, textAlign: 'right' },
  stacked: { flex: 1 },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
  body: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: space.md, gap: space.md },
});
