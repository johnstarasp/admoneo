import { StyleSheet } from 'react-native';

import { radii } from '@/theme';

import { ICON_CELL_SIZE, SELECTED_BORDER_WIDTH } from './constants';

export const styles = StyleSheet.create({
  cell: {
    width: ICON_CELL_SIZE,
    height: ICON_CELL_SIZE,
    borderRadius: radii.md,
    borderWidth: SELECTED_BORDER_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
