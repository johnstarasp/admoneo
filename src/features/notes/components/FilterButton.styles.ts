import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

export const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    gap: space.xs,
    paddingHorizontal: space.md,
    borderRadius: radii.pill,
  },
  label: { flexShrink: 1 },
});
