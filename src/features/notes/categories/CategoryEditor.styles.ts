import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

export const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { paddingHorizontal: space.lg, paddingVertical: space.md },
  content: { paddingHorizontal: space.lg, gap: space.md },
  input: { borderRadius: radii.md, paddingHorizontal: space.md, paddingVertical: space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  actions: { gap: space.sm, paddingTop: space.md },
});
