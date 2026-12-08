import { StyleSheet } from 'react-native';

import { space } from '@/theme';

export const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingTop: space.sm },
  rowStacked: { flexDirection: 'column-reverse', alignItems: 'stretch', gap: space.sm },
  titles: { flex: 1, paddingHorizontal: space.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flexShrink: 1 },
  buttons: { flexDirection: 'row', gap: space.sm, paddingTop: space.xs },
  buttonsStacked: { alignSelf: 'flex-end' },
  button: { alignItems: 'center', justifyContent: 'center' },
});
