import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';

import type { ConfettiPiece as Piece } from './confetti';
import { styles } from './Delight.styles';

type ConfettiPieceProps = {
  piece: Piece;
  /** Its flight (transform and opacity), from useConfettiPieceStyle. */
  flightStyle: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
};

/** One confetti dot or strip, centred on the burst's origin. */
export const ConfettiPiece = ({ piece, flightStyle }: ConfettiPieceProps) => (
  <Animated.View
    style={[
      styles.piece,
      {
        left: -piece.width / 2,
        top: -piece.height / 2,
        width: piece.width,
        height: piece.height,
        borderRadius: piece.round ? piece.width / 2 : 1,
        backgroundColor: piece.color,
      },
      flightStyle,
    ]}
  />
);
