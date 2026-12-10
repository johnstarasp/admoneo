import { StyleSheet } from 'react-native';

import { space } from '@/theme';

export const styles = StyleSheet.create({
  /** Sized by its rows; shrinks and scrolls once the sheet reaches its cap. */
  list: { flexGrow: 0, flexShrink: 1 },
  rows: { paddingVertical: space.xs },
});
