import { Platform, StyleSheet } from 'react-native';

import { space } from '@/theme';

export const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Platform.OS === 'ios' ? 0 : space.md },
});
