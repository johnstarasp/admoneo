import { StyleSheet } from 'react-native';

import { space } from '@/theme';

export const styles = StyleSheet.create({
  // Bleeds to the screen edges so chips scroll under them, while the first chip lines up with the cards.
  scroller: { marginHorizontal: -space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg },
});
