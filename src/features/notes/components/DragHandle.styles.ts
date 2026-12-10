import { StyleSheet } from 'react-native';

import { MIN_TARGET } from '@/components/constants';
import { space } from '@/theme';

export const styles = StyleSheet.create({
  handle: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md,
    minWidth: MIN_TARGET,
    minHeight: MIN_TARGET,
  },
});
