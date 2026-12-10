import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

import { CATEGORY_BAR_WIDTH, NOTE_PIN_ACTION_WIDTH, NOTE_SWIPE_ACTIONS_WIDTH } from '../constants';

export const styles = StyleSheet.create({
  card: { borderRadius: radii.md, overflow: 'hidden', marginBottom: space.sm },
  // The swipeable clips its actions to the card's rounded corners.
  swipe: { overflow: 'hidden', borderRadius: radii.md },
  row: { flex: 1, flexDirection: 'row' },
  bar: { width: CATEGORY_BAR_WIDTH },
  main: { flex: 1, paddingVertical: space.md, paddingLeft: space.md, paddingRight: space.sm, gap: 3, justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  icon: { paddingTop: 2 },
  title: { flex: 1 },
  progress: { paddingTop: 2 },
  handle: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md },
  actions: { flexDirection: 'row' },
  pinRoom: { width: NOTE_PIN_ACTION_WIDTH },
  actionsRoom: { width: NOTE_SWIPE_ACTIONS_WIDTH },
});
