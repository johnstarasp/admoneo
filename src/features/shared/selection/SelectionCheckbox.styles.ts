import { StyleSheet } from 'react-native';

import { CHECKBOX_SIZE } from './constants';

export const styles = StyleSheet.create({
  box: {
    width: CHECKBOX_SIZE,
    height: CHECKBOX_SIZE,
    borderRadius: CHECKBOX_SIZE / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
