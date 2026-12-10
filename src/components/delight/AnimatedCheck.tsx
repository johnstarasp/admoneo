import Svg from 'react-native-svg';

import { AnimatedPath } from './animated-path';
import { CHECK_PATH, CHECK_PATH_LENGTH, CHECK_STROKE_WIDTH, CHECK_VIEWBOX } from './constants';
import type { useCheckDraw } from './use-check-draw';

type AnimatedCheckProps = {
  size: number;
  color: string;
  /** The stroke's animated dash offset, from useCheckDraw. */
  checkProps: ReturnType<typeof useCheckDraw>['checkProps'];
  testID?: string;
};

/** A check mark drawn as one stroke; how much of it shows is animated by `checkProps`. Decorative. */
export const AnimatedCheck = ({ size, color, checkProps, testID }: AnimatedCheckProps) => (
  <Svg
    testID={testID}
    width={size}
    height={size}
    viewBox={CHECK_VIEWBOX}
    accessible={false}
    importantForAccessibility="no">
    <AnimatedPath
      d={CHECK_PATH}
      fill="none"
      stroke={color}
      strokeWidth={CHECK_STROKE_WIDTH}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={CHECK_PATH_LENGTH}
      animatedProps={checkProps}
    />
  </Svg>
);
