import { memo } from 'react';

import { useAllClearBurst } from '../use-all-clear-burst';
import { AllClearCelebration } from './AllClearCelebration';

/** Plays the All clear celebration each time `runKey` goes up (see useAllClearCelebration). */
export const AllClearCelebrationContainer = memo(({ runKey }: { runKey: number }) => {
  const burst = useAllClearBurst(runKey);
  return (
    <AllClearCelebration
      visible={burst.visible}
      badgeStyle={burst.badgeStyle}
      checkProps={burst.checkProps}
      showConfetti={burst.showConfetti}
      pieces={burst.pieces}
      progress={burst.progress}
    />
  );
});
AllClearCelebrationContainer.displayName = 'AllClearCelebrationContainer';
