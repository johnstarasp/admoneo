import { MaterialSymbolsRounded_500Medium_Filled } from '@expo-google-fonts/material-symbols-rounded/500Medium_Filled';

import type { IconFont } from './icon-font';

/**
 * Material Symbols **Rounded**, medium weight, filled. expo-symbols ships only the default (outlined)
 * style; Rounded shares its codepoints, so it plugs in as a custom Android "weight".
 */
export const iconFont: IconFont | null = {
  name: 'MaterialSymbolsRounded_500Medium_Filled',
  font: MaterialSymbolsRounded_500Medium_Filled,
};
