import { ActionSheet } from '@/components/ActionSheet';
import type { NotesSort } from '@/domain/notes';
import { useT } from '@/i18n';

import { SORT_OPTIONS } from '../constants';

type SortSheetProps = {
  visible: boolean;
  /** The current sort: checked. */
  sort: NotesSort;
  onSelect: (sort: NotesSort) => void;
  onClose: () => void;
};

/** The Notes sort sheet: My order / Newest first / Oldest first, the current one checked, and Cancel. */
export const SortSheet = ({ visible, sort, onSelect, onClose }: SortSheetProps) => {
  const t = useT();
  return (
    <ActionSheet
      visible={visible}
      testID="sort-sheet"
      title={t('notes.sortTitle')}
      actions={SORT_OPTIONS.map((o) => ({ key: o.value, label: t(o.labelKey), checked: o.value === sort }))}
      cancelLabel={t('actions.cancel')}
      onSelect={onSelect}
      onClose={onClose}
    />
  );
};
