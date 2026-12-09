import type { ComponentRef } from 'react';
import type { TextInput } from 'react-native';

/** An item's text field, as a ref sees it (to move focus). */
export type TextInputHandle = ComponentRef<typeof TextInput>;

/** What a checklist item reports, by item id. The editor container binds these to the view model. */
export type ChecklistItemHandlers = {
  onToggle: (id: string) => void;
  onChangeText: (id: string, text: string) => void;
  /** Return on the item: a new item after it. */
  onSubmit: (id: string) => void;
  /** Backspace on the item (an empty item is then removed). */
  onBackspace: (id: string) => void;
  onFocus: (id: string) => void;
  onDelete: (id: string) => void;
  /** Reorders the open items; indexes count open items only. */
  onMove: (fromIndex: number, toIndex: number) => void;
};
