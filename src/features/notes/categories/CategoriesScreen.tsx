import type { ReactNode } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import type { PanGesture } from 'react-native-gesture-handler';
import type { AnimatedStyle } from 'react-native-reanimated';
import {
  NestedReorderableList,
  ScrollViewContainer,
  type ReorderableListReorderEvent,
} from 'react-native-reorderable-list';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyIllustration } from '@/components/illustrations/EmptyIllustration';
import { listBottomPadding } from '@/components/list-bottom-padding';
import { Text } from '@/components/Text';
import type { NoteCategory } from '@/domain/notes';
import { useT } from '@/i18n';
import { space, useTheme, DRAG_SCROLL_INSETS, NO_SCROLL_BARS } from '@/theme';

import { styles } from './CategoriesScreen.styles';
import { CategoryListRowContainer } from './CategoryListRowContainer';
import { LIST_BOTTOM_GAP } from './constants';
import { NewCategoryButton } from './NewCategoryButton';

type CategoriesScreenProps = {
  categories: NoteCategory[];
  /** Loaded, and there are no categories: show the empty state. */
  isEmpty: boolean;
  /** The empty state's illustration float, from useIdleFloat. */
  emptyIllustrationStyle?: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
  /** The list's drag pan (limited to the handles, so a swipe on a row scrolls), from the container. */
  dragPan: PanGesture;
  /** The editor sheet, when open. */
  editor: ReactNode;
  onMove: (fromIndex: number, toIndex: number) => void;
  onMoveStep: (id: string, step: -1 | 1) => void;
  onOpen: (id: string) => void;
  onAdd: () => void;
};

const keyOf = (c: NoteCategory) => c.id;

/** The categories list: draggable rows (tap to edit), "+ New category" at the end, and an empty state. */
export const CategoriesScreen = ({
  categories,
  isEmpty,
  emptyIllustrationStyle,
  dragPan,
  editor,
  onMove,
  onMoveStep,
  onOpen,
  onAdd,
}: CategoriesScreenProps) => {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const count = categories.length;
  const onReorder = ({ from, to }: ReorderableListReorderEvent) => onMove(from, to);
  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <ScrollViewContainer {...NO_SCROLL_BARS} {...DRAG_SCROLL_INSETS}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: space.md,
          paddingHorizontal: space.lg,
          paddingBottom: listBottomPadding(Platform.OS, insets.bottom) + LIST_BOTTOM_GAP,
        }}>
        <NestedReorderableList
          data={categories}
          keyExtractor={keyOf}
          onReorder={onReorder}
          panGesture={dragPan}
          renderItem={({ item, index }) => (
            <CategoryListRowContainer
              category={item}
              isFirst={index === 0}
              isLast={index === count - 1}
              onOpen={onOpen}
              onMoveStep={onMoveStep}
              dragPan={dragPan}
            />
          )}
        />
        {isEmpty ? (
          <View style={styles.empty}>
            <EmptyIllustration kind="noCategories" floatStyle={emptyIllustrationStyle} />
            <Text variant="title" accessibilityRole="header" style={styles.center}>
              {t('categories.emptyTitle')}
            </Text>
            <Text color="textMuted" style={styles.center}>
              {t('categories.emptyBody')}
            </Text>
          </View>
        ) : null}
        <NewCategoryButton onPress={onAdd} />
      </ScrollViewContainer>
      {editor}
    </View>
  );
};
