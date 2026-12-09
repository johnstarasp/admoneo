import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

import { SHEET_MAX_HEIGHT } from './constants';

export const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: SHEET_MAX_HEIGHT,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  title: { flexShrink: 1 },
  action: { justifyContent: 'center', alignItems: 'flex-end' },
});
