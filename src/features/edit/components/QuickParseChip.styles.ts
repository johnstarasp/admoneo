import { StyleSheet } from 'react-native';

import { MIN_TARGET } from '@/components/constants';
import { radii, space } from '@/theme';

export const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: space.md,
    minHeight: MIN_TARGET,
  },
  body: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap', // large text: the Use pill drops under the words
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.sm,
    minHeight: MIN_TARGET,
  },
  texts: { flexGrow: 1, flexShrink: 1, flexBasis: 160, gap: 2 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  summary: { flexShrink: 1 },
  matched: { textDecorationLine: 'underline' },
  use: {
    borderRadius: radii.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 2,
  },
  dismiss: { alignItems: 'center', justifyContent: 'center', width: MIN_TARGET, alignSelf: 'stretch' },
});
