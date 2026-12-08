import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

export const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { gap: space.md },
  search: { minHeight: 44, borderRadius: radii.md, paddingHorizontal: space.md },
});
