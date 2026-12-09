import { StyleSheet } from 'react-native';

import { space } from '@/theme';

export const styles = StyleSheet.create({
  fill: { flex: 1 },
  empty: { alignItems: 'center', gap: space.sm, paddingVertical: space.xxl },
  center: { textAlign: 'center' },
});
