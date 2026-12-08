import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

export const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: radii.sm + 2, padding: 2, gap: 2 },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xs,
    paddingVertical: space.sm,
    borderRadius: radii.sm,
  },
  // flex: 0 so Yoga does not turn the basis back into 0 (flex: 1 above); grow and shrink stay explicit.
  segmentLarge: { flex: 0, flexGrow: 1, flexShrink: 1, flexBasis: 'auto' },
});
