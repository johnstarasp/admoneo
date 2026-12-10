import { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import type { ConfettiPiece } from './confetti';
import { confettiFrame } from './confetti-motion';

/** One piece's animated transform and opacity, read from the burst's shared progress (GPU-cheap: no layout). */
export const useConfettiPieceStyle = (progress: SharedValue<number>, piece: ConfettiPiece) =>
  useAnimatedStyle(() => {
    const f = confettiFrame(piece, progress.get());
    return {
      opacity: f.opacity,
      transform: [{ translateX: f.x }, { translateY: f.y }, { rotate: `${f.rotate}deg` }],
    };
  });
