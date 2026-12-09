import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

export const styles = StyleSheet.create({
  card: { gap: space.md },
  actions: { flexDirection: 'row', justifyContent: 'flex-end' },
  button: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.lg, borderRadius: radii.pill },
});
