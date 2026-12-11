import { memo } from 'react';
import { Path } from 'react-native-svg';

import { sparklePath } from './paths';

type SparkleProps = {
  x: number;
  y: number;
  /** Radius, in the 160 box. */
  r: number;
  color: string;
};

/** A soft four-point sparkle. Draw inside an illustration's Svg. */
export const Sparkle = memo(({ x, y, r, color }: SparkleProps) => <Path d={sparklePath(x, y, r)} fill={color} />);
Sparkle.displayName = 'Sparkle';
