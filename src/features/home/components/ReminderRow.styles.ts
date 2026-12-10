import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

import { ACTION_WIDTH } from './constants';

export const styles = StyleSheet.create({
  card: { borderRadius: radii.md },
  gap: { marginBottom: space.sm },
  container: { overflow: 'hidden', borderRadius: radii.md },
  row: { flexDirection: 'row', alignItems: 'stretch', paddingLeft: space.sm },
  checkHit: { alignItems: 'center', justifyContent: 'center', width: 48 },
  check: {
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** The fill that grows inside the circle as a Done is drawn; covers the 2 pt border. */
  checkFill: { position: 'absolute', top: -2, left: -2, right: -2, bottom: -2 },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md + 2,
    paddingLeft: space.xs,
    paddingRight: space.lg,
    minHeight: 68,
  },
  text: { flex: 1, gap: 3 },
  metaRowLarge: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  metaLarge: { flex: 1 },
  // Decorative badges only; text never fades (see the title above).
  faded: { opacity: 0.45 },
  struck: { textDecorationLine: 'line-through' },
  tabular: { fontVariant: ['tabular-nums'] },
  chips: { flexDirection: 'row', gap: space.sm },
  chip: { alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row' },
  action: {
    width: ACTION_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
});
