import { memo, useCallback, useMemo } from 'react';
import type { AccessibilityActionEvent, AccessibilityActionInfo } from 'react-native';
import { useReorderableDrag } from 'react-native-reorderable-list';

import { categoryDisplayName, type NoteCategory } from '@/domain/notes';
import { useT } from '@/i18n';

import { categoryIconSpec, ROW_ACTIONS } from '../constants';
import { CategoryListRow } from './CategoryListRow';

export type CategoryListRowContainerProps = {
  category: NoteCategory;
  isFirst: boolean;
  isLast: boolean;
  onOpen: (id: string) => void;
  onMoveStep: (id: string, step: -1 | 1) => void;
};

/** A category row with its drag handle, accessibility actions (Move up / down) and handlers. */
const CategoryListRowView = ({ category, isFirst, isLast, onOpen, onMoveStep }: CategoryListRowContainerProps) => {
  const t = useT();
  const drag = useReorderableDrag();
  const open = useCallback(() => onOpen(category.id), [onOpen, category.id]);
  const accessibilityActions = useMemo(() => {
    const actions: AccessibilityActionInfo[] = [];
    if (!isFirst) actions.push({ name: ROW_ACTIONS.up, label: t('notes.moveUp') });
    if (!isLast) actions.push({ name: ROW_ACTIONS.down, label: t('notes.moveDown') });
    return actions;
  }, [isFirst, isLast, t]);
  const onAccessibilityAction = useCallback(
    (e: AccessibilityActionEvent) => {
      const name = e.nativeEvent.actionName;
      if (name === ROW_ACTIONS.up || name === ROW_ACTIONS.down) {
        onMoveStep(category.id, name === ROW_ACTIONS.up ? -1 : 1);
      }
    },
    [onMoveStep, category.id],
  );
  return (
    <CategoryListRow
      testID={`category-row-${category.id}`}
      name={categoryDisplayName(category, t)}
      color={category.color}
      icon={categoryIconSpec(category.icon)}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={onAccessibilityAction}
      onPress={open}
      onDragStart={drag}
    />
  );
};

/** Every reload hands over new category objects: compare what the row shows. */
const sameRow = (a: CategoryListRowContainerProps, b: CategoryListRowContainerProps): boolean =>
  a.category.id === b.category.id &&
  a.category.updatedAt === b.category.updatedAt &&
  a.category.name === b.category.name &&
  a.category.color === b.category.color &&
  a.category.icon === b.category.icon &&
  a.isFirst === b.isFirst &&
  a.isLast === b.isLast &&
  a.onOpen === b.onOpen &&
  a.onMoveStep === b.onMoveStep;

export const CategoryListRowContainer = memo(CategoryListRowView, sameRow);
CategoryListRowContainer.displayName = 'CategoryListRowContainer';
