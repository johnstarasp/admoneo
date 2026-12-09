import { StyleSheet } from 'react-native';

import { space } from '@/theme';

export const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.xl, gap: space.sm },
  input: { paddingVertical: space.xs },
  /** The body takes the rest of the screen, so a tap anywhere below the text lands in it. */
  body: { flexGrow: 1, textAlignVertical: 'top' },
  notFound: { padding: space.lg, justifyContent: 'space-between' },
  notFoundBody: { gap: space.sm, paddingTop: space.xl },
});
