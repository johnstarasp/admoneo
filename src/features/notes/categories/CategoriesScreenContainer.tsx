import { useIsFocused } from 'expo-router';

import { useIdleFloat } from '@/components/delight/use-idle-float';

import { useHandleDragPan } from '../use-handle-drag-pan';
import { CategoriesScreen } from './CategoriesScreen';
import { CategoryEditorContainer } from './CategoryEditorContainer';
import { useCategoriesViewModel } from './use-categories-view-model';

/** The Categories screen's behaviour: the list view model, the editor sheet it opens and the empty state's float. */
export const CategoriesScreenContainer = () => {
  const vm = useCategoriesViewModel();
  const { editor } = vm;
  const dragPan = useHandleDragPan();
  const isEmpty = vm.isLoaded && vm.categories.length === 0;
  // The empty state's illustration floats only while Categories is the screen in front.
  const isFocused = useIsFocused();
  const emptyIllustrationStyle = useIdleFloat(isFocused && isEmpty);
  const sheet = editor ? (
    <CategoryEditorContainer
      key={editor.kind === 'edit' ? editor.category.id : 'new'}
      category={editor.kind === 'edit' ? editor.category : null}
      onClose={vm.closeEditor}
    />
  ) : null;
  return (
    <CategoriesScreen
      categories={vm.categories}
      isEmpty={isEmpty}
      emptyIllustrationStyle={emptyIllustrationStyle}
      dragPan={dragPan}
      editor={sheet}
      onMove={vm.onMove}
      onMoveStep={vm.onMoveStep}
      onOpen={vm.openEdit}
      onAdd={vm.openNew}
    />
  );
};
