import type { ReactElement } from 'react';

import type { NoteMenuAction } from '../note-menu';

export type NoteContextMenuProps = {
  actions: NoteMenuAction[];
  /** Android: the menu is showing (a long press opened it). iOS opens and closes its menu itself. */
  open: boolean;
  onDismiss: () => void;
  /** The row the menu belongs to: one element. */
  children: ReactElement;
};
