import { useHandleDragPan } from '../use-handle-drag-pan';
import { CategoriesScreen } from './CategoriesScreen';
import { CategoryEditorContainer } from './CategoryEditorContainer';
import { useCategoriesViewModel } from './use-categories-view-model';

/** The Categories screen's behaviour: the list view model and the editor sheet it opens. */
export const CategoriesScreenContainer = () => {
  const vm = useCategoriesViewModel();
  const { editor } = vm;
  const dragPan = useHandleDragPan();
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
      isLoaded={vm.isLoaded}
      dragPan={dragPan}
      editor={sheet}
      onMove={vm.onMove}
      onMoveStep={vm.onMoveStep}
      onOpen={vm.openEdit}
      onAdd={vm.openNew}
    />
  );
};
