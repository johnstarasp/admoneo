import type { NoteCategory } from '@/domain/notes';
import { PromptHost } from '@/features/shared/PromptHost';
import { useT } from '@/i18n';

import { categoryIconSpec } from '../constants';
import { CategoryEditor } from './CategoryEditor';
import { COLOR_TOKENS, ICON_KEYS } from './constants';
import { useCategoryEditor } from './use-category-editor';

type CategoryEditorContainerProps = {
  /** The category to edit, or null for a new one. */
  category: NoteCategory | null;
  onClose: () => void;
};

/** The category sheet's behaviour: the form hook, the labelled colour and icon choices. */
export const CategoryEditorContainer = ({ category, onClose }: CategoryEditorContainerProps) => {
  const t = useT();
  const editor = useCategoryEditor(category, onClose);
  const colors = COLOR_TOKENS.map((value) => ({
    value,
    label: t(`categories.colors.${value}`),
    selected: value === editor.color,
  }));
  const icons = ICON_KEYS.map((value) => ({
    value,
    label: t(`categories.icons.${value}`),
    spec: categoryIconSpec(value),
    selected: value === editor.icon,
  }));
  return (
    <CategoryEditor
      isEditing={editor.isEditing}
      name={editor.name}
      nameTaken={editor.nameTaken}
      canSave={editor.canSave}
      color={editor.color}
      colors={colors}
      icons={icons}
      onChangeName={editor.setName}
      onSelectColor={editor.setColor}
      onSelectIcon={editor.setIcon}
      onSave={editor.save}
      onCancel={onClose}
      onDelete={editor.remove}
      prompts={<PromptHost />}
    />
  );
};
