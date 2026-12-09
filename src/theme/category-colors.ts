import type { CategoryColor } from '@/domain/notes';

import type { Scheme } from './colors';

/** Category accents. Each value is used as text, icon and bar colour, so it keeps 4.5:1 on the card in its scheme. */
export const CATEGORY_COLORS: Record<CategoryColor, { light: string; dark: string }> = {
  grey: { light: '#636366', dark: '#AEAEB2' },
  red: { light: '#C62828', dark: '#FF8A80' },
  orange: { light: '#B85400', dark: '#FFAB40' },
  yellow: { light: '#8A6500', dark: '#FFD54F' },
  green: { light: '#2E7D32', dark: '#81C784' },
  teal: { light: '#00796B', dark: '#4DB6AC' },
  blue: { light: '#1565C0', dark: '#64B5F6' },
  indigo: { light: '#3949AB', dark: '#9FA8DA' },
  purple: { light: '#7B1FA2', dark: '#CE93D8' },
  pink: { light: '#C2185B', dark: '#F48FB1' },
  brown: { light: '#6D4C41', dark: '#BCAAA4' },
  slate: { light: '#455A64', dark: '#90A4AE' },
};

export const categoryColor = (token: CategoryColor, scheme: Scheme): string =>
  CATEGORY_COLORS[token][scheme];
