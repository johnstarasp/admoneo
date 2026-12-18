import { StyleSheet } from 'react-native';

import { space } from '@/theme';

export const styles = StyleSheet.create({
  fill: { flex: 1 },
  fab: { position: 'absolute', right: space.xl },
  headerButtons: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
