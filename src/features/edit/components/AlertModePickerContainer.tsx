import { memo, useState } from 'react';
import { useWindowDimensions, type LayoutChangeEvent } from 'react-native';

import type { AlertMode } from '@/domain/types';

import { AlertModePicker } from './AlertModePicker';
import { MIN_SEGMENT_WIDTH } from './constants';

type AlertModePickerContainerProps = { options: AlertMode[]; value: AlertMode; onChange: (m: AlertMode) => void };

/** Measures the track to stack the segments when they would not fit. Renders nothing for a single option. */
export const AlertModePickerContainer = memo(({ options, value, onChange }: AlertModePickerContainerProps) => {
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  if (options.length < 2) return null;
  const stacked = width > 0 && width / options.length < MIN_SEGMENT_WIDTH * fontScale;
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  return <AlertModePicker options={options} value={value} onChange={onChange} stacked={stacked} onLayout={onLayout} />;
});
AlertModePickerContainer.displayName = 'AlertModePickerContainer';
