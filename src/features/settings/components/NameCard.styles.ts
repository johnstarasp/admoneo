import { StyleSheet } from 'react-native';

import { space } from '@/theme';

export const styles = StyleSheet.create({
  card: { gap: space.sm },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.sm, rowGap: space.xs },
  pron: { flexShrink: 1 },
  kind: { marginLeft: 'auto' },
  rule: { height: StyleSheet.hairlineWidth },
  next: { alignSelf: 'flex-end' },
});
