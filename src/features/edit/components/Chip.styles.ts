import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

export const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    paddingHorizontal: space.md + 2,
    paddingVertical: space.sm,
    borderRadius: radii.pill,
    maxWidth: '100%',
  },
  label: { flexShrink: 1 },
});
