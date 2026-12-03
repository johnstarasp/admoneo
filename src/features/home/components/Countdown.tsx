import { memo } from 'react';

import { Text } from '@/components/Text';
import { useNow } from '@/hooks/use-now';
import { useT } from '@/i18n';
import { formatCountdown } from '@/i18n/format';

/** Live "in 1h 24m". The only Home component that re-renders every second. */
export const Countdown = memo(function Countdown({ target }: { target: number }) {
  const t = useT();
  const now = useNow(1000);
  return (
    <Text variant="countdown" color="onHero" accessibilityRole="timer">
      {formatCountdown(Math.max(0, target - now), t)}
    </Text>
  );
});
