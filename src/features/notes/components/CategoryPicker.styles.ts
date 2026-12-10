import { StyleSheet } from 'react-native';

export const styles = StyleSheet.create({
  /** Sized by its rows; shrinks and scrolls once the sheet reaches its cap. */
  list: { flexGrow: 0, flexShrink: 1 },
});
