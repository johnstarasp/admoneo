import { StyleSheet } from 'react-native';

import { space } from '@/theme';

export const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  header: { flexShrink: 1, paddingTop: space.xl, paddingBottom: space.sm, paddingHorizontal: space.xs },
  action: { paddingBottom: space.sm + 4, paddingHorizontal: space.xs },
});
