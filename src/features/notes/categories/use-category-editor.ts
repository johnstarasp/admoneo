import { useCallback, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { categoryDisplayName, type CategoryColor, type NoteCategory } from '@/domain/notes';
import { useT } from '@/i18n';
import { analytics } from '@/services/analytics';
import { useServices } from '@/services/app-services';
import { telemetry } from '@/services/telemetry';

import { confirmDeleteCategory } from './category-actions';
import { DEFAULT_NEW_COLOR, DEFAULT_NEW_ICON } from './constants';

export type CategoryEditor = {
  isEditing: boolean;
  name: string;
  setName: (name: string) => void;
  color: CategoryColor;
  setColor: (color: CategoryColor) => void;
  icon: string;
  setIcon: (icon: string) => void;
  /** The name is already used by another category. */
  nameTaken: boolean;
  canSave: boolean;
  save: () => Promise<void>;
  remove: () => void;
};

/** The category form: its fields, the duplicate-name check, and save / delete. `category` is null for a new one. */
export const useCategoryEditor = (category: NoteCategory | null, onClose: () => void): CategoryEditor => {
  const { notes: service } = useServices();
  const t = useT();
  const [name, setNameState] = useState(category ? categoryDisplayName(category, t) : '');
  const [color, setColor] = useState<CategoryColor>(category?.color ?? DEFAULT_NEW_COLOR);
  const [icon, setIcon] = useState(category?.icon ?? DEFAULT_NEW_ICON);
  const [nameTaken, setNameTaken] = useState(false);
  const [saving, setSaving] = useState(false);

  const setName = useCallback((next: string) => {
    setNameState(next);
    setNameTaken(false);
  }, []);

  const trimmed = name.trim();
  const canSave = trimmed !== '' && !saving;

  const save = async () => {
    if (trimmed === '' || saving) return;
    setSaving(true);
    try {
      if (await service.categoryNameTaken(trimmed, t, category?.id)) {
        setNameTaken(true);
        AccessibilityInfo.announceForAccessibility(t('categories.nameTaken'));
        return;
      }
      if (category) {
        // A default keeps following the language until the user types a different name.
        const renamed = trimmed !== categoryDisplayName(category, t);
        await service.updateCategory(category.id, { ...(renamed ? { name: trimmed } : {}), color, icon });
      } else {
        await service.createCategory({ name: trimmed, color, icon });
        analytics.event('category_created');
      }
      onClose();
    } catch (e) {
      telemetry.captureException(e, { op: 'categories.save' });
    } finally {
      setSaving(false);
    }
  };

  const remove = () => {
    if (!category) return;
    confirmDeleteCategory(t, () => {
      service
        .deleteCategory(category.id)
        .then(onClose)
        .catch((e: unknown) => telemetry.captureException(e, { op: 'categories.delete' }));
    });
  };

  return { isEditing: category !== null, name, setName, color, setColor, icon, setIcon, nameTaken, canSave, save, remove };
};
