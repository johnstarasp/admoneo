import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

export const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    borderRadius: radii.md,
  },
  /** Side by side, the buttons share the row equally. */
  inRow: { flex: 1 },
  label: { textAlign: 'center' },
});
