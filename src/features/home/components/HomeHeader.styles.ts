import { StyleSheet } from 'react-native';

import { space } from '@/theme';

export const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingTop: space.sm },
  titles: { flex: 1, paddingHorizontal: space.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flexShrink: 1, flexGrow: 1 },
  selectRow: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: -space.sm },
});
