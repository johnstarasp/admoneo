import { StyleSheet } from 'react-native';

import { typography } from '@/theme/typography';

import { NAME_LINE, POKE } from './constants';

export const NAME_LINE_HEIGHT = POKE.nameSize * NAME_LINE;

export const styles = StyleSheet.create({
  row: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  letter: { ...typography.largeTitle, fontSize: POKE.nameSize, lineHeight: NAME_LINE_HEIGHT },
});
