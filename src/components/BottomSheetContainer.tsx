import type { ReactElement } from 'react';

import { BottomSheet } from './BottomSheet';
import { useSheetDrag, type SheetListProps } from './use-sheet-drag';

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
  /** iOS: the sheet has finished sliding away. */
  onDismiss?: () => void;
  /**
   * The rows: an Animated list styled to shrink (`flexGrow: 0, flexShrink: 1`), so it scrolls once the sheet is at
   * its cap. It spreads `list` (scroll events and no top bounce), so a pull down at its top drags the sheet.
   */
  children: (list: SheetListProps) => ReactElement;
};

/** A bottom sheet's behaviour: drag down to close (handle, header, or the list at its top). Draws BottomSheet. */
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
  children,
}: BottomSheetContainerProps) => {
  const drag = useSheetDrag(visible, onClose);
  return (
    <BottomSheet
      visible={visible}
      testID={testID}
      title={title}
      titleLines={titleLines}
      subtitle={subtitle}
      actionLabel={actionLabel}
      divided={divided}
      footer={footer}
      onClose={onClose}
      onDismiss={onDismiss}
      animationType={drag.animationType}
      headerGesture={drag.headerGesture}
      listGesture={drag.listGesture}
      sheetStyle={drag.sheetStyle}
      onSheetLayout={drag.onSheetLayout}>
      {children(drag.list)}
    </BottomSheet>
  );
};
