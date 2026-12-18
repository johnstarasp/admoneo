import { StyleSheet } from 'react-native';

import { radii, shadows, space } from '@/theme';

import { SELECTION_BAR_HEIGHT } from './constants';

export const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    minHeight: SELECTION_BAR_HEIGHT - space.sm,
    borderRadius: radii.lg,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.sm,
    ...shadows.floating,
  },
  action: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: space.sm,
    minHeight: 44,
  },
});
