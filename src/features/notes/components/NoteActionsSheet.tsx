import { ActionSheet } from '@/components/ActionSheet';
import type { IconSpec } from '@/components/icons';
import type { SheetAction } from '@/components/sheet-action';
import type { CategoryColor } from '@/domain/notes';
import { useT } from '@/i18n';
import { useTextScale } from '@/theme/useTextScale';

import { NOTE_TITLE_LINES, NOTE_TITLE_LINES_LARGE } from '../constants';
import type { NoteMenuActionKey } from '../note-menu';
import { NoteActionsSubtitle } from './NoteActionsSubtitle';

type NoteActionsSheetProps = {
  visible: boolean;
  /** The note's display title. */
  title: string;
  categoryName: string;
  categoryIcon: IconSpec | null;
  categoryColor: CategoryColor | null;
  progress: { done: number; total: number } | null;
  /** Pin / Unpin, Make reminder, Archive / Unarchive, Delete. */
  actions: SheetAction<NoteMenuActionKey>[];
  onSelect: (key: NoteMenuActionKey) => void;
  onClose: () => void;
  onDismiss: () => void;
};

/** A note's long-press sheet: its title, category and progress, then its actions and Cancel. */
export const NoteActionsSheet = ({
  visible,
  title,
  categoryName,
  categoryIcon,
  categoryColor,
  progress,
  actions,
  onSelect,
  onClose,
  onDismiss,
}: NoteActionsSheetProps) => {
  const t = useT();
  const { isLarge } = useTextScale();
  return (
    <ActionSheet
      visible={visible}
      testID="note-actions-sheet"
      title={title}
      titleLines={isLarge ? NOTE_TITLE_LINES_LARGE : NOTE_TITLE_LINES}
      subtitle={
        <NoteActionsSubtitle
          categoryName={categoryName}
          categoryIcon={categoryIcon}
          categoryColor={categoryColor}
          progress={progress}
        />
      }
      actions={actions}
      cancelLabel={t('actions.cancel')}
      onSelect={onSelect}
      onClose={onClose}
      onDismiss={onDismiss}
    />
  );
};
