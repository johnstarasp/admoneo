import { StyleSheet } from 'react-native';

import { space } from '@/theme';

export const styles = StyleSheet.create({
  // Top-aligned, so the box and the handle stay beside the first line when the text wraps.
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  box: { alignItems: 'center', justifyContent: 'center', paddingRight: space.xs },
  input: { flex: 1, paddingVertical: space.sm },
  done: { textDecorationLine: 'line-through' },
  handle: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md },
});
