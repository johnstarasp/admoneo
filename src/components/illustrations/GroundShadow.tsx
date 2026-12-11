import { memo } from 'react';
import { Ellipse } from 'react-native-svg';

import type { IllustrationColors } from '@/theme';

import { GROUND } from './constants';

type GroundShadowProps = {
  colors: IllustrationColors;
};

/** The soft ground shadow under every illustration's shapes (no backdrop). Draw inside an illustration's Svg. */
export const GroundShadow = memo(({ colors }: GroundShadowProps) => (
  <Ellipse cx={GROUND.cx} cy={GROUND.cy} rx={GROUND.rx} ry={GROUND.ry} fill={colors.shadow} />
));
GroundShadow.displayName = 'GroundShadow';
