import type { TFunction } from 'i18next';

import { showAlert } from '@/features/shared/native-alert';

/** Native confirm before deleting a category: its notes move to No category. */
export const confirmDeleteCategory = (t: TFunction, onDelete: () => void): void => {
  showAlert(t('categories.deleteTitle'), t('categories.deleteMessage'), [
    { text: t('actions.cancel'), style: 'cancel' },
    { text: t('actions.delete'), style: 'destructive', onPress: onDelete },
  ]);
};
