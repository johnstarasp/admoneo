import { StyleSheet } from 'react-native';

import { space } from '@/theme';

export const styles = StyleSheet.create({
  editor: { gap: space.xs },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, alignSelf: 'flex-start' },
  // Wraps beside the icon instead of running off the edge (Greek at the largest text sizes).
  addLabel: { flexShrink: 1 },
  done: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.xs },
  untick: { alignSelf: 'flex-start', justifyContent: 'center' },
});
