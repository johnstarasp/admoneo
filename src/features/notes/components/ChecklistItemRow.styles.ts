import { StyleSheet } from 'react-native';

import { space } from '@/theme';

export const styles = StyleSheet.create({
  // Top-aligned, so the box and the handle stay beside the first line when the text wraps.
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  box: { alignItems: 'center', justifyContent: 'center', paddingRight: space.xs },
  /** Holds the text and, while a tick sweeps in, the line over its first line. */
  field: { flex: 1 },
  input: { paddingVertical: space.sm },
  done: { textDecorationLine: 'line-through' },
  /** Over the text's first line; as wide as that line's text (the hidden copy sizes it). */
  strike: { position: 'absolute', top: space.sm, left: 0, right: 0, alignItems: 'flex-start' },
  strikeText: { color: 'transparent' },
  strikeLine: { position: 'absolute', top: '50%', left: 0, right: 0, transformOrigin: 'left' },
});
