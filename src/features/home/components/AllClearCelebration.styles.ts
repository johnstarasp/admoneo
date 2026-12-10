import { StyleSheet } from 'react-native';

import { ALL_CLEAR_BADGE, ALL_CLEAR_TOP } from './constants';

export const styles = StyleSheet.create({
  anchor: { position: 'absolute', left: 0, right: 0, top: `${ALL_CLEAR_TOP * 100}%`, alignItems: 'center' },
  badge: {
    width: ALL_CLEAR_BADGE,
    height: ALL_CLEAR_BADGE,
    borderRadius: ALL_CLEAR_BADGE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** The confetti flies out from the badge's centre. */
  burst: { position: 'absolute', top: ALL_CLEAR_BADGE / 2, left: '50%' },
});
