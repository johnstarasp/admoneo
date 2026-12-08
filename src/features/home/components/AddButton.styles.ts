import { StyleSheet } from 'react-native';

import { ADD_BUTTON_SIZE } from './constants';

export const styles = StyleSheet.create({
  button: { width: ADD_BUTTON_SIZE, height: ADD_BUTTON_SIZE },
  circle: {
    width: ADD_BUTTON_SIZE,
    height: ADD_BUTTON_SIZE,
    borderRadius: ADD_BUTTON_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
