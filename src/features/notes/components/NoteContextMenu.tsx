import type { NoteContextMenuProps } from './note-context-menu-props';

/** Web and tests: no native context menu; the row's actions stay reachable by swipe and accessibility actions. */
export const NoteContextMenu = ({ children }: NoteContextMenuProps) => children;
