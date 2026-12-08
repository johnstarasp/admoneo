import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

export const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  first: { borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg },
  last: { borderBottomLeftRadius: radii.lg, borderBottomRightRadius: radii.lg },
  text: { flex: 1, gap: 2 },
  when: { alignItems: 'flex-end' },
  whenText: { textAlign: 'right' },
});
