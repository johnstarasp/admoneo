import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

export const styles = StyleSheet.create({
  card: { marginBottom: space.lg, gap: space.md },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  text: { flex: 1, gap: space.xs },
  close: { alignItems: 'center', justifyContent: 'center', marginTop: -space.sm, marginRight: -space.sm },
  actions: { flexDirection: 'row', justifyContent: 'flex-end' },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    borderRadius: radii.pill,
  },
});
