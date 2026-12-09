import { useCallback, useMemo, useState } from 'react';
import { Keyboard } from 'react-native';

import { categoryDisplayName, type NoteCategory } from '@/domain/notes';
import { useT } from '@/i18n';

import { categoryIconSpec } from '../constants';
import type { CategoryChoice } from './CategoryOption';
import { CategoryPicker } from './CategoryPicker';
import { CategoryRow } from './CategoryRow';

type CategoryPickerContainerProps = {
  categories: NoteCategory[];
  /** The note's category, or null for none. */
  category: NoteCategory | null;
  onChange: (id: string | null) => void;
};

/** The category row and its list: whether the list is open, and the choices with their display names. */
export const CategoryPickerContainer = ({ categories, category, onChange }: CategoryPickerContainerProps) => {
  const t = useT();
  const [open, setOpen] = useState(false);
  const selectedId = category?.id ?? null;

  const choices = useMemo<CategoryChoice[]>(
    () => [
      ...categories.map((c) => ({
        id: c.id,
        label: categoryDisplayName(c, t),
        color: c.color,
        icon: categoryIconSpec(c.icon),
        selected: c.id === selectedId,
      })),
      { id: null, label: t('notes.noCategory'), color: null, icon: null, selected: selectedId === null },
    ],
    [categories, selectedId, t],
  );

  const onOpen = useCallback(() => {
    Keyboard.dismiss();
    setOpen(true);
  }, []);
  const onClose = useCallback(() => setOpen(false), []);
  const onSelect = useCallback(
    (id: string | null) => {
      setOpen(false);
      if (id !== selectedId) onChange(id);
    },
    [onChange, selectedId],
  );

  return (
    <>
      <CategoryRow
        label={category ? categoryDisplayName(category, t) : t('notes.noCategory')}
        color={category?.color ?? null}
        icon={category ? categoryIconSpec(category.icon) : null}
        onPress={onOpen}
      />
      <CategoryPicker visible={open} choices={choices} onSelect={onSelect} onClose={onClose} />
    </>
  );
};
