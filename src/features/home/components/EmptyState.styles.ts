import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

export const styles = StyleSheet.create({
  container: { alignItems: 'center', paddingTop: space.xxl * 2, paddingHorizontal: space.xl, gap: space.md },
  /** Large text: less room above, so the title and Add still fit a small phone's first screen. */
  largeText: { paddingTop: space.lg },
  compact: { paddingTop: space.sm },
  center: { textAlign: 'center' },
  body: { maxWidth: 320 },
  add: {
    marginTop: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 50,
    paddingHorizontal: space.xl,
    borderRadius: radii.pill,
  },
});
