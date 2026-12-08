import { View } from 'react-native';

import { Text } from '@/components/Text';

import { styles } from './HistoryEmpty.styles';

type HistoryEmptyProps = { title: string; body: string | null };

/** What History shows when nothing matches. */
export const HistoryEmpty = ({ title, body }: HistoryEmptyProps) => {
  return (
    <View style={styles.container}>
      <Text variant="title" accessibilityRole="header" style={styles.center}>
        {title}
      </Text>
      {body ? (
        <Text color="textMuted" style={styles.center}>
          {body}
        </Text>
      ) : null}
    </View>
  );
};
