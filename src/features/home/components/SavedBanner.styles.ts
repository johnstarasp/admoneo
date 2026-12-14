import { StyleSheet } from 'react-native';

import { shadows, space } from '@/theme';

export const styles = StyleSheet.create({
  anchor: { position: 'absolute', left: space.lg, right: space.lg, alignItems: 'center' },
  pill: {
    borderRadius: 999,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    ...shadows.floating,
  },
});
