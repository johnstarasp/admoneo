import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

export const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  day: {
    flexGrow: 1,
    flexBasis: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xs,
    borderRadius: radii.sm,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  step: { borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  stepValue: { flex: 1, textAlign: 'center' },
});
