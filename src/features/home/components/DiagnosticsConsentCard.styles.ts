import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

export const styles = StyleSheet.create({
  card: { marginBottom: space.lg, gap: space.md },
  text: { gap: space.xs },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm },
  // Large text: stacked at the leading edge, so the answers never run off the card or sit under the + button.
  actionsLarge: { flexDirection: 'column', alignItems: 'flex-start' },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    borderRadius: radii.pill,
  },
});
