import { StyleSheet } from 'react-native';

import { LAUNCH_TILE_SIZE } from './launch/geometry';

export const styles = StyleSheet.create({
  overlay: { zIndex: 1000 },
  tile: { position: 'absolute', width: LAUNCH_TILE_SIZE, height: LAUNCH_TILE_SIZE },
});
