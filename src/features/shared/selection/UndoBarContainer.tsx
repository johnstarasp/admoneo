import { undoCurrent, useUndoEntry } from './undo-store';
import { UndoBar } from './UndoBar';

/** The Undo bar for whatever bulk action is waiting in the undo store. */
export const UndoBarContainer = ({ bottom }: { bottom: number }) => {
  const entry = useUndoEntry();
  return <UndoBar message={entry?.message ?? null} onUndo={undoCurrent} bottom={bottom} />;
};
