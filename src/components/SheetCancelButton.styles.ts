import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

export const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: space.lg,
    marginTop: space.sm,
    marginBottom: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    borderRadius: radii.md,
  },
  label: { textAlign: 'center' },
});
