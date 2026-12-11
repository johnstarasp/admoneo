import { View, type StyleProp, type ViewStyle } from 'react-native';
import type { AnimatedStyle } from 'react-native-reanimated';

import { EmptyIllustration } from '@/components/illustrations/EmptyIllustration';
import type { IllustrationKind } from '@/components/illustrations/types';
import { Text } from '@/components/Text';

import { styles } from './HistoryEmpty.styles';

type HistoryEmptyProps = {
  title: string;
  body: string | null;
  illustration: IllustrationKind;
  /** The illustration's slow idle float, from useIdleFloat. */
  illustrationStyle?: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
};

/** What History shows when nothing matches. */
export const HistoryEmpty = ({ title, body, illustration, illustrationStyle }: HistoryEmptyProps) => {
  return (
    <View style={styles.container}>
      <EmptyIllustration kind={illustration} floatStyle={illustrationStyle} />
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
