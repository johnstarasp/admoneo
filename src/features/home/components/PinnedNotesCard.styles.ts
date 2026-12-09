import { StyleSheet } from 'react-native';

import { space } from '@/theme';

import { PINNED_DOT } from './constants';

export const styles = StyleSheet.create({
  card: { marginTop: space.sm, paddingVertical: space.sm },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space.sm,
  },
  label: { flexShrink: 1 },
  seeAll: { justifyContent: 'center', alignItems: 'flex-end' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dot: { width: PINNED_DOT, height: PINNED_DOT, borderRadius: PINNED_DOT / 2 },
  title: { flex: 1 },
});
