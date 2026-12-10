import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

export const styles = StyleSheet.create({
  card: { marginBottom: space.lg, gap: space.md },
  text: { gap: space.xs },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm },
  // Large text: one row of two equal halves, so the answers never run off the card and take one line of height.
  actionsLarge: { justifyContent: 'flex-start' },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    borderRadius: radii.pill,
  },
  buttonLarge: { flex: 1, paddingHorizontal: space.sm, paddingVertical: space.xs },
  answer: { textAlign: 'center' },
});
