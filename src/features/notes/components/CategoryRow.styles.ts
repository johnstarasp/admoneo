import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

import { CATEGORY_DOT_SIZE } from '../constants';

export const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.xs, alignSelf: 'flex-start' },
  dot: { width: CATEGORY_DOT_SIZE, height: CATEGORY_DOT_SIZE, borderRadius: radii.pill },
  label: { flexShrink: 1 },
});
