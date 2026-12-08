import { Text } from '@/components/Text';

/** Live "in 1h 24m". */
export const Countdown = ({ text }: { text: string }) => (
  <Text variant="countdown" color="onHero" accessibilityRole="timer">
    {text}
  </Text>
);
