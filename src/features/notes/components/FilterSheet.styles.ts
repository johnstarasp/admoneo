import { StyleSheet } from 'react-native';

import { space } from '@/theme';

export const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  title: { flexShrink: 1 },
  done: { justifyContent: 'center', alignItems: 'flex-end' },
  /** Sets Edit categories apart from the filters above it. */
  separator: { height: StyleSheet.hairlineWidth, marginHorizontal: space.lg, marginVertical: space.sm },
});
