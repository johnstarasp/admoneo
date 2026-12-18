/** What a screen's header shows for selection: the Select button, or Cancel / count / Select all. */
export type SelectionHeader = {
  selecting: boolean;
  /** There is something to select; Select is hidden otherwise. */
  canSelect: boolean;
  /** "3 selected" while selecting. */
  title: string;
  allSelected: boolean;
  onSelect: () => void;
  onCancel: () => void;
  onToggleAll: () => void;
};
