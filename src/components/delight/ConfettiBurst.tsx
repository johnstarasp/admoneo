import { View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

import type { ConfettiPiece } from './confetti';
import { ConfettiPieceContainer } from './ConfettiPieceContainer';
import { styles } from './Delight.styles';

type ConfettiBurstProps = { pieces: ConfettiPiece[]; progress: SharedValue<number> };

/** The confetti pieces, flying out from this zero-size point. Never takes a touch. */
export const ConfettiBurst = ({ pieces, progress }: ConfettiBurstProps) => (
  <View testID="confetti-burst" pointerEvents="none" style={styles.origin}>
    {pieces.map((p) => (
      <ConfettiPieceContainer key={p.key} piece={p} progress={progress} />
    ))}
  </View>
);
