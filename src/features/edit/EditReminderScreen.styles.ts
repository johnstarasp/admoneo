import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

export const styles = StyleSheet.create({
  fill: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.sm,
  },
  topBarLarge: { paddingHorizontal: space.lg, paddingTop: space.md, gap: space.xs },
  topActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.md },
  topAction: { justifyContent: 'center', flexShrink: 1 },
  topActionEnd: { alignItems: 'flex-end' },
  dimmed: { opacity: 0.45 },
  topSide: { flex: 1, alignItems: 'flex-start', justifyContent: 'center' },
  topTitle: { flex: 2, textAlign: 'center' },
  content: { padding: space.lg, gap: space.sm, paddingBottom: space.xl },
  titleCard: { gap: space.xs, paddingVertical: space.md },
  input: { paddingVertical: space.xs },
  sectionLabel: { marginTop: space.md, marginHorizontal: space.xs },
  pickerCard: { paddingHorizontal: space.sm, paddingVertical: space.sm },
  optionsCard: { marginTop: space.md, paddingVertical: space.xs },
  separator: { height: StyleSheet.hairlineWidth },
  hint: { marginTop: space.md, gap: space.xs },
  hintAction: { alignSelf: 'flex-start', justifyContent: 'center' },
  footer: { paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.sm },
  footerHint: { textAlign: 'center' },
  primary: {
    borderRadius: radii.pill,
    paddingVertical: space.md + 2,
    paddingHorizontal: space.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryLabel: { textAlign: 'center' },
  notFound: { padding: space.lg, justifyContent: 'space-between' },
  notFoundBody: { gap: space.sm, paddingTop: space.xl },
});
