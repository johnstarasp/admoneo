import { FlatList, Modal, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { categoryDisplayName, isAllNotes, type NoteCategory, type NotesFilter } from '@/domain/notes';
import { useT } from '@/i18n';
import { useTheme, NO_SCROLL_BARS } from '@/theme';

import { categoryIconSpec } from '../constants';
import { FilterOption } from './FilterOption';
import { styles } from './FilterSheet.styles';

type FilterSheetProps = {
  visible: boolean;
  categories: NoteCategory[];
  filter: NotesFilter;
  /** "No category" is listed only when some note has none (or it is ticked). */
  showNoCategory: boolean;
  onToggleCategory: (id: string) => void;
  onToggleNoCategory: () => void;
  onToggleArchived: () => void;
  onClear: () => void;
  onEditCategories: () => void;
  onClose: () => void;
};

/** The filter sheet (iOS page sheet, Android full screen): tick any mix of categories, No category and Archived. */
export const FilterSheet = ({
  visible,
  categories,
  filter,
  showNoCategory,
  onToggleCategory,
  onToggleNoCategory,
  onToggleArchived,
  onClear,
  onEditCategories,
  onClose,
}: FilterSheetProps) => {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const rows = [
    <FilterOption key="all" label={t('notes.filterAll')} icon="note" checked={isAllNotes(filter)} onPress={onClear} />,
    ...categories.map((c) => (
      <FilterOption
        key={c.id}
        label={categoryDisplayName(c, t)}
        icon={categoryIconSpec(c.icon)}
        color={c.color}
        checked={filter.categoryIds.includes(c.id)}
        onPress={() => onToggleCategory(c.id)}
      />
    )),
    ...(showNoCategory
      ? [<FilterOption key="none" label={t('notes.filterNone')} icon="tag" checked={filter.noCategory} onPress={onToggleNoCategory} />]
      : []),
    <FilterOption key="archived" label={t('notes.filterArchived')} icon="archive" checked={filter.archived} onPress={onToggleArchived} />,
    <View
      key="separator"
      testID="filter-sheet-separator"
      style={[styles.separator, { backgroundColor: colors.separator }]}
    />,
    <FilterOption key="edit" label={t('notes.editCategories')} icon="edit" onPress={onEditCategories} />,
  ];
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : undefined}
      onRequestClose={onClose}>
      <View testID="filter-sheet" style={[styles.fill, { backgroundColor: colors.background, paddingTop: Platform.OS === 'ios' ? 0 : insets.top }]}>
        <View style={styles.header}>
          <Text variant="headline" accessibilityRole="header" style={styles.title}>
            {t('notes.filter.title')}
          </Text>
          <Pressable onPress={onClose} accessibilityLabel={t('actions.done')} style={styles.done}>
            <Text variant="body" color="tint">
              {t('actions.done')}
            </Text>
          </Pressable>
        </View>
        <FlatList {...NO_SCROLL_BARS}
          data={rows}
          keyExtractor={(row) => String(row.key)}
          contentContainerStyle={{ paddingBottom: insets.bottom }}
          renderItem={({ item }) => item}
        />
      </View>
    </Modal>
  );
};
