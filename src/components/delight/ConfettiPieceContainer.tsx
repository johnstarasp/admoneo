import { memo } from 'react';
import type { SharedValue } from 'react-native-reanimated';

import type { ConfettiPiece as Piece } from './confetti';
import { ConfettiPiece } from './ConfettiPiece';
import { useConfettiPieceStyle } from './use-confetti-piece-style';

type ConfettiPieceContainerProps = { piece: Piece; progress: SharedValue<number> };

/** Binds one piece to the burst's progress. */
export const ConfettiPieceContainer = memo(({ piece, progress }: ConfettiPieceContainerProps) => {
  const flightStyle = useConfettiPieceStyle(progress, piece);
  return <ConfettiPiece piece={piece} flightStyle={flightStyle} />;
});
ConfettiPieceContainer.displayName = 'ConfettiPieceContainer';
