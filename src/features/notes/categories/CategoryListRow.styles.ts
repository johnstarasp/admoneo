import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

import { LIST_DOT_SIZE } from './constants';

export const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', borderRadius: radii.md, marginBottom: space.sm },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingLeft: space.lg },
  /** Large text: the dot and icon on one line, the name on its own full-width line below. */
  mainStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: space.xs },
  marks: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  dot: { width: LIST_DOT_SIZE, height: LIST_DOT_SIZE, borderRadius: radii.pill },
  name: { flex: 1 },
  nameStacked: { flex: 0, alignSelf: 'stretch' },
  handle: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md },
});
