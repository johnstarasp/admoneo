import { Platform, TextInput, View } from 'react-native';

import type { NoteCategory, NotesFilter } from '@/domain/notes';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';

import { FilterChips } from './FilterChips';
import { styles } from './NotesListHeader.styles';
import { NotesTipCard } from './NotesTipCard';

export type NotesListHeaderProps = {
  showTip: boolean;
  onDismissTip: () => void;
  query: string;
  searchPlaceholder: string;
  onChangeQuery: (query: string) => void;
  categories: NoteCategory[];
  filter: NotesFilter;
  showNoneFilter: boolean;
  onChangeFilter: (filter: NotesFilter) => void;
  onEditCategories: () => void;
};

/** Above the notes: the tip, the search field (Android; iOS searches in the header) and the filter chips. */
export const NotesListHeader = ({
  showTip,
  onDismissTip,
  query,
  searchPlaceholder,
  onChangeQuery,
  categories,
  filter,
  showNoneFilter,
  onChangeFilter,
  onEditCategories,
}: NotesListHeaderProps) => {
  const t = useT();
  const { colors, typography } = useTheme();
  return (
    <View style={styles.header}>
      {showTip ? <NotesTipCard onDismiss={onDismissTip} /> : null}
      {Platform.OS === 'ios' ? null : (
        <TextInput
          value={query}
          onChangeText={onChangeQuery}
          placeholder={searchPlaceholder}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={t('notes.searchPlaceholder')}
          returnKeyType="search"
          submitBehavior="blurAndSubmit"
          clearButtonMode="while-editing"
          style={[typography.body, styles.search, { backgroundColor: colors.cardPressed, color: colors.text }]}
        />
      )}
      <FilterChips
        categories={categories}
        filter={filter}
        showNone={showNoneFilter}
        onChange={onChangeFilter}
        onEditCategories={onEditCategories}
      />
    </View>
  );
};
