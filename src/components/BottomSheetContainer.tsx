import type { ReactElement } from 'react';
import type { DimensionValue, LayoutChangeEvent } from 'react-native';
import { useAnimatedStyle } from 'react-native-reanimated';

import { BottomSheet } from './BottomSheet';
import { useSheetDrag, type SheetListProps } from './use-sheet-drag';
import { useSheetPresence } from './use-sheet-presence';

type BottomSheetContainerProps = {
  visible: boolean;
  testID: string;
  title: string;
  /** The title wraps to this many lines; leave out for no limit. */
  titleLines?: number;
  /** A line (or more) under the title. */
  subtitle?: ReactElement | null;
  /** The header's button (Done, Cancel); it closes the sheet. Leave out for none. */
  actionLabel?: string;
  /** A hairline under the header. */
  divided?: boolean;
  /** Under the list: a Cancel button. */
  footer?: ReactElement | null;
  onClose: () => void;
  /** The sheet has finished sliding away (iOS: the modal reports it; Android: once the panel is down). */
  onDismiss?: () => void;
  /** The sheet's cap, as a share of the screen; 75% when left out. */
  maxHeight?: DimensionValue;
  /**
   * The rows: an Animated list styled to shrink (`flexGrow: 0, flexShrink: 1`), so it scrolls once the sheet is at
   * its cap. It spreads `list` (scroll events and no top bounce), so a pull down at its top drags the sheet.
   */
  children: (list: SheetListProps) => ReactElement;
};

/**
 * A bottom sheet's behaviour: the dim at once and the panel sliding in and out (useSheetPresence), and drag down to
 * close (handle, header, or the list at its top). Draws BottomSheet.
 */
export const BottomSheetContainer = ({
  visible,
  testID,
  title,
  titleLines,
  subtitle,
  actionLabel,
  divided,
  footer,
  onClose,
  onDismiss,
  maxHeight,
  children,
}: BottomSheetContainerProps) => {
  const presence = useSheetPresence(visible, onDismiss);
  const drag = useSheetDrag(visible, onClose);
  const { enter, fade, scrim } = presence;
  const { offset } = drag;
  const sheetStyle = useAnimatedStyle(() => ({
    opacity: fade.get(),
    transform: [{ translateY: enter.get() + offset.get() }],
  }));
  const scrimStyle = useAnimatedStyle(() => ({ opacity: scrim.get() }));
  const onSheetLayout = (e: LayoutChangeEvent) => {
    drag.onSheetLayout(e);
    presence.onPanelLayout(e.nativeEvent.layout.height);
  };
  return (
    <BottomSheet
      visible={presence.mounted}
      testID={testID}
      title={title}
      titleLines={titleLines}
      subtitle={subtitle}
      actionLabel={actionLabel}
      divided={divided}
      footer={footer}
      onClose={onClose}
      onDismiss={onDismiss}
      maxHeight={maxHeight}
      scrimStyle={scrimStyle}
      headerGesture={drag.headerGesture}
      listGesture={drag.listGesture}
      sheetStyle={sheetStyle}
      onSheetLayout={onSheetLayout}>
      {children(drag.list)}
    </BottomSheet>
  );
};
