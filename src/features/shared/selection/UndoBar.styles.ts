import { StyleSheet } from 'react-native';

import { radii, shadows, space } from '@/theme';

export const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    borderRadius: radii.lg,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: space.lg,
    paddingRight: space.xs,
    paddingVertical: space.xs,
    gap: space.sm,
    ...shadows.floating,
  },
  message: { flex: 1 },
  undo: { paddingHorizontal: space.md, paddingVertical: space.sm, minHeight: 44, justifyContent: 'center' },
});
