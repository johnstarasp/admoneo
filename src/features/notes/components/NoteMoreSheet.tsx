import { ActionSheet } from '@/components/ActionSheet';
import type { NoteKind } from '@/domain/notes';
import { useT } from '@/i18n';

import { NOTE_CONVERT_ICONS } from '../constants';

export type NoteMoreSheetProps = {
  visible: boolean;
  /** The note's kind: a text note converts to a checklist, a checklist to text. */
  kind: NoteKind;
  onConvert: () => void;
  onClose: () => void;
  onDismiss: () => void;
};

/** The editor's More (⋯) sheet: Convert to checklist / Convert to text, and Cancel. */
export const NoteMoreSheet = ({ visible, kind, onConvert, onClose, onDismiss }: NoteMoreSheetProps) => {
  const t = useT();
  return (
    <ActionSheet
      visible={visible}
      testID="note-more-sheet"
      title={t('notes.moreActions')}
      actions={[
        {
          key: 'convert',
          label: t(kind === 'checklist' ? 'notes.convertToText' : 'notes.convertToChecklist'),
          icon: NOTE_CONVERT_ICONS[kind],
        },
      ]}
      cancelLabel={t('actions.cancel')}
      onSelect={onConvert}
      onClose={onClose}
      onDismiss={onDismiss}
    />
  );
};
