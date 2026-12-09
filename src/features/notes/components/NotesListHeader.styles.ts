import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

export const styles = StyleSheet.create({
  header: { gap: space.md, paddingBottom: space.sm },
  search: { minHeight: 44, borderRadius: radii.md, paddingHorizontal: space.md },
});
