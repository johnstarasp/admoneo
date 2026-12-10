import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

export const styles = StyleSheet.create({
  card: { borderRadius: radii.lg, padding: space.xl, gap: space.xs, marginTop: space.lg },
  body: { gap: space.sm },
  /** Everything inside the card: fades out as a Done completes, before the next reminder fades in. */
  content: { gap: space.xs },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  label: { flexDirection: 'row', alignItems: 'center', gap: space.xs + 2, flexShrink: 1 },
  shrink: { flexShrink: 1 },
  timeRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: space.sm },
  tabular: { fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.md },
  // Large text: one full-width button per line instead of a ragged wrap.
  actionsLarge: { flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'stretch' },
  buttonLarge: { justifyContent: 'center', paddingVertical: space.sm },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs + 2,
    minHeight: 44,
    paddingHorizontal: space.lg + 2,
    borderRadius: radii.pill,
  },
});
