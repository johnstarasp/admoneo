import { StyleSheet } from 'react-native';

import { radii } from '@/theme';

import { SWATCH_SIZE } from './constants';

export const styles = StyleSheet.create({
  swatch: {
    width: SWATCH_SIZE,
    height: SWATCH_SIZE,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
