import { memo } from 'react';

import { useNow } from '@/hooks/use-now';
import { useT } from '@/i18n';
import { formatCountdown } from '@/i18n/format';

import { Countdown } from './Countdown';

/** Ticks every second: the only Home component that re-renders that often. */
export const CountdownContainer = memo(({ target }: { target: number }) => {
  const t = useT();
  const now = useNow(1000);
  return <Countdown text={formatCountdown(Math.max(0, target - now), t)} />;
});
CountdownContainer.displayName = 'CountdownContainer';
