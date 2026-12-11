import { memo } from 'react';
import { Circle, Ellipse, G } from 'react-native-svg';

import type { IllustrationColors } from '@/theme';

import { DISC, GROUND } from './constants';

type IllustrationBackdropProps = {
  colors: IllustrationColors;
};

/** The soft disc every illustration sits on, and the shadow its shapes cast. Draw inside an illustration's Svg. */
export const IllustrationBackdrop = memo(({ colors }: IllustrationBackdropProps) => (
  <G>
    <Circle cx={DISC.cx} cy={DISC.cy} r={DISC.r} fill={colors.disc} />
    <Ellipse cx={GROUND.cx} cy={GROUND.cy} rx={GROUND.rx} ry={GROUND.ry} fill={colors.shadow} />
  </G>
));
IllustrationBackdrop.displayName = 'IllustrationBackdrop';
