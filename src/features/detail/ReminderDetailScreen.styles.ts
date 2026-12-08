import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

export const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: space.lg, gap: space.md },
  label: { marginTop: space.md },
  note: { marginTop: space.sm },
  facts: { gap: space.md },
  fact: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  factText: { flex: 1 },
  pending: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  pendingLarge: { flexDirection: 'column', alignItems: 'stretch' },
  pendingText: { flex: 1, gap: 2 },
  pendingTextLarge: { flex: 0 },
  focus: { borderWidth: 2, gap: space.md },
  history: { paddingVertical: space.xs },
  historyRow: { paddingVertical: space.md, gap: 2 },
  actions: { marginTop: space.lg, gap: space.sm },
  action: {
    minHeight: 48,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
  },
  actionLabel: { textAlign: 'center' }, // a label that wraps at large text stays centred
  notFound: { padding: space.lg, justifyContent: 'space-between' },
  notFoundBody: { flex: 1, justifyContent: 'center', gap: space.sm },
});
