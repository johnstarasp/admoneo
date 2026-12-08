import { Card } from '@/components/Card';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';

import { styles } from '../EditReminderScreen.styles';

type HintProps = { message: string; action?: { label: string; onPress: () => void } };

/** A card with a message and an optional link ("Open Settings ›"). */
export const Hint = ({ message, action }: HintProps) => {
  return (
    <Card style={styles.hint}>
      <Text variant="callout" accessibilityLiveRegion="polite">
        {message}
      </Text>
      {action ? (
        <Pressable onPress={action.onPress} accessibilityRole="link" style={styles.hintAction}>
          <Text variant="headline">{action.label} ›</Text>
        </Pressable>
      ) : null}
    </Card>
  );
};
