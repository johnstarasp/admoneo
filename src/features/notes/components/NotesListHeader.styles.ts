import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

import { FILTER_LIST_GAP } from '../constants';

export const styles = StyleSheet.create({
  header: { gap: space.md, marginBottom: FILTER_LIST_GAP },
  search: { minHeight: 44, borderRadius: radii.md, paddingHorizontal: space.md },
});
