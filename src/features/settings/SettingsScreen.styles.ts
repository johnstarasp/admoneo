import { StyleSheet } from 'react-native';

import { space } from '@/theme';

export const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg },
  section: { gap: space.sm },
  card: { gap: space.md },
  group: { gap: space.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  switchText: { flex: 1, gap: space.xs },
  switchRowLarge: { flexDirection: 'column', alignItems: 'flex-start' },
  linkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, gap: space.md },
  separator: { height: StyleSheet.hairlineWidth },
});
