import { useCallback, type Ref } from 'react';
import { View } from 'react-native';
import type { PanGesture } from 'react-native-gesture-handler';
import {
  NestedReorderableList,
  type ReorderableListRenderItemInfo,
  type ReorderableListReorderEvent,
} from 'react-native-reorderable-list';

import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { ChecklistItem } from '@/domain/notes';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';

import { CHECKBOX_ICON_SIZE } from '../constants';
import type { ChecklistItemHandlers, TextInputHandle } from './checklist-item-handlers';
import { styles } from './ChecklistEditor.styles';
import { ChecklistItemRowContainer } from './ChecklistItemRowContainer';
import { DraggableChecklistItemContainer } from './DraggableChecklistItemContainer';

type ChecklistEditorProps = {
  openItems: ChecklistItem[];
  doneItems: ChecklistItem[];
  /** The open list's drag pan (limited to the handles), from the container. */
  dragPan: PanGesture;
  /** Each item's field ref, so the container can move focus. */
  inputRefFor: (id: string) => Ref<TextInputHandle>;
  handlers: ChecklistItemHandlers;
  /** False while a convert runs: the items are read-only. */
  editable: boolean;
  onAddItem: () => void;
  onUntickAll: () => void;
  /** The item just ticked: its strike-through sweeps in. */
  tickedId?: string | null;
};

const keyOf = (item: ChecklistItem) => item.id;

/**
 * A checklist's body: the open items (dragged by their handles), Add item, then the done items struck through,
 * and Untick all while any item is ticked. Lives inside the editor's ScrollViewContainer.
 */
export const ChecklistEditor = ({
  openItems,
  doneItems,
  dragPan,
  inputRefFor,
  handlers,
  editable,
  onAddItem,
  onUntickAll,
  tickedId = null,
}: ChecklistEditorProps) => {
  const t = useT();
  const { colors } = useTheme();
  const openCount = openItems.length;
  const renderOpen = useCallback(
    ({ item, index }: ReorderableListRenderItemInfo<ChecklistItem>) => (
      <DraggableChecklistItemContainer
        item={item}
        index={index}
        isFirst={index === 0}
        isLast={index === openCount - 1}
        inputRef={inputRefFor(item.id)}
        handlers={handlers}
        editable={editable}
        dragPan={dragPan}
      />
    ),
    [openCount, inputRefFor, handlers, editable, dragPan],
  );
  const onReorder = ({ from, to }: ReorderableListReorderEvent) => handlers.onMove(from, to);
  return (
    <View style={styles.editor}>
      <NestedReorderableList
        data={openItems}
        renderItem={renderOpen}
        keyExtractor={keyOf}
        onReorder={onReorder}
        panGesture={dragPan}
        // Not a scroll view of its own: the keyboard controller lifts a focused item only when the nearest
        // scrollable scroll view around it is the note's KeyboardAwareScrollView.
        scrollEnabled={false}
        keyboardShouldPersistTaps="handled"
      />
      <Pressable onPress={onAddItem} accessibilityLabel={t('notes.addItem')} style={styles.addRow}>
        <Icon name="plus" size={CHECKBOX_ICON_SIZE} color="tint" />
        <Text color="tint" style={styles.addLabel}>
          {t('notes.addItem')}
        </Text>
      </Pressable>
      {doneItems.length > 0 ? (
        <View style={[styles.done, { borderTopColor: colors.separator }]}>
          {doneItems.map((item, index) => (
            <ChecklistItemRowContainer
              key={item.id}
              item={item}
              openIndex={null}
              isFirst={index === 0}
              isLast={index === doneItems.length - 1}
              inputRef={inputRefFor(item.id)}
              handlers={handlers}
              editable={editable}
              animateTick={item.id === tickedId}
            />
          ))}
          <Pressable onPress={onUntickAll} accessibilityLabel={t('notes.untickAll')} style={styles.untick}>
            <Text color="tint">{t('notes.untickAll')}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
};
