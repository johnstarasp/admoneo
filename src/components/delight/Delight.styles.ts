import { StyleSheet } from 'react-native';

import { space } from '@/theme';

import { EMPTY_ILLUSTRATION_SIZE } from './constants';

export const styles = StyleSheet.create({
  /** The burst's origin: a zero-size point the pieces fly out from. */
  origin: { width: 0, height: 0 },
  piece: { position: 'absolute' },
  illustration: {
    width: EMPTY_ILLUSTRATION_SIZE,
    height: EMPTY_ILLUSTRATION_SIZE,
    borderRadius: EMPTY_ILLUSTRATION_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
});
