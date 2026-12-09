import { View } from 'react-native';

import { useTheme } from '@/theme';

/** Stand-in for the category editor (plan 8, Task 7 replaces it); the header carries the title. */
export const CategoriesPlaceholder = () => {
  const { colors } = useTheme();
  return <View style={{ flex: 1, backgroundColor: colors.background }} />;
};
