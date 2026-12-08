import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

export const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: radii.sm + 2, padding: 2, gap: 2 },
  trackStacked: { flexDirection: 'column' },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    paddingHorizontal: space.xs,
    paddingVertical: space.sm,
    borderRadius: radii.sm,
  },
  segmentStacked: { flex: 0 },
  label: { flexShrink: 1, textAlign: 'center' },
});
