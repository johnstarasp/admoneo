import { memo, useCallback, useState } from 'react';
import type { LayoutChangeEvent, TextLayoutEvent } from 'react-native';

import { HEADER_MARK_SIZE } from '@/components/launch/geometry';
import type { SelectionHeader } from '@/features/shared/selection/selection-header';
import { scaledSize, useTextScale } from '@/theme/useTextScale';

import { MARK_CAP_LIFT, TITLE_MAX_SCALE } from './constants';
import { HomeHeader } from './HomeHeader';
import { markLift, type LineMetrics } from './mark-lift';

type HomeHeaderContainerProps = { subtitle: string; selection: SelectionHeader };

/** Measures the title's first line so the brand mark sits on the centre of its capitals in every language. */
export const HomeHeaderContainer = memo((props: HomeHeaderContainerProps) => {
  const { fontScale } = useTextScale();
  // The mark tracks the title's size (capped like the title) so it never looks lost beside it.
  const markSize = scaledSize(HEADER_MARK_SIZE, fontScale, TITLE_MAX_SCALE);
  const [line, setLine] = useState<LineMetrics | null>(null);
  const [titleHeight, setTitleHeight] = useState(0);
  const onTitleTextLayout = useCallback((e: TextLayoutEvent) => {
    const first = e.nativeEvent.lines[0];
    if (first && first.capHeight > 0) setLine({ y: first.y, ascender: first.ascender, capHeight: first.capHeight });
  }, []);
  const onTitleLayout = useCallback((e: LayoutChangeEvent) => setTitleHeight(e.nativeEvent.layout.height), []);
  const lift = line && titleHeight > 0 ? markLift(line, titleHeight) : -markSize * MARK_CAP_LIFT;
  return (
    <HomeHeader
      {...props}
      markSize={markSize}
      markLift={lift}
      onTitleTextLayout={onTitleTextLayout}
      onTitleLayout={onTitleLayout}
    />
  );
});
HomeHeaderContainer.displayName = 'HomeHeaderContainer';
