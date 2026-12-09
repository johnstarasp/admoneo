import { ScrollView } from 'react-native';

import { Text } from '@/components/Text';
import { space, useTheme } from '@/theme';

type NotePlaceholderProps = { title: string };

/** Stand-in for the note editor (plan 8, Task 6 replaces it): shows the note's title. */
export const NotePlaceholder = ({ title }: NotePlaceholderProps) => {
  const { colors } = useTheme();
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: space.lg }}>
      <Text variant="title">{title}</Text>
    </ScrollView>
  );
};
