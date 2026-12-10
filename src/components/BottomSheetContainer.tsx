import type { ReactElement } from 'react';

import { BottomSheet } from './BottomSheet';
import { useSheetDrag, type SheetListProps } from './use-sheet-drag';

type BottomSheetContainerProps = {
  visible: boolean;
  testID: string;
  title: string;
  /** The header's button (Done, Cancel); it closes the sheet. */
  actionLabel: string;
  onClose: () => void;
  /**
   * The rows: an Animated list styled to shrink (`flexGrow: 0, flexShrink: 1`), so it scrolls once the sheet is at
   * its cap. It spreads `list` (scroll events and no top bounce), so a pull down at its top drags the sheet.
   */
  children: (list: SheetListProps) => ReactElement;
};

/** A bottom sheet's behaviour: drag down to close (handle, header, or the list at its top). Draws BottomSheet. */
export const BottomSheetContainer = ({ visible, testID, title, actionLabel, onClose, children }: BottomSheetContainerProps) => {
  const drag = useSheetDrag(visible, onClose);
  return (
    <BottomSheet
      visible={visible}
      testID={testID}
      title={title}
      actionLabel={actionLabel}
      onClose={onClose}
      animationType={drag.animationType}
      headerGesture={drag.headerGesture}
      listGesture={drag.listGesture}
      sheetStyle={drag.sheetStyle}
      onSheetLayout={drag.onSheetLayout}>
      {children(drag.list)}
    </BottomSheet>
  );
};
