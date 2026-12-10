import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

import { DIALOG_MAX_WIDTH } from './constants';

export const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl },
  card: {
    width: '100%',
    maxWidth: DIALOG_MAX_WIDTH,
    maxHeight: '100%',
    borderRadius: radii.lg,
    padding: space.lg,
    paddingTop: space.xl,
    gap: space.sm,
  },
  /** Very large text on a small phone: the texts scroll, the buttons stay. */
  texts: { flexGrow: 0, flexShrink: 1 },
  textsContent: { gap: space.sm },
  centered: { textAlign: 'center' },
  row: { flexDirection: 'row', gap: space.sm, marginTop: space.md },
  column: { flexDirection: 'column', gap: space.sm, marginTop: space.md },
});
