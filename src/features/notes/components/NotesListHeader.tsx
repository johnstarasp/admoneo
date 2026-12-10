import { Platform, TextInput, View } from 'react-native';

import { useT } from '@/i18n';
import { useTheme } from '@/theme';

import type { FilterLabel } from '../filter-label';
import { FilterButton } from './FilterButton';
import { styles } from './NotesListHeader.styles';
import { NotesTipCard } from './NotesTipCard';

export type NotesListHeaderProps = {
  showTip: boolean;
  onDismissTip: () => void;
  query: string;
  searchPlaceholder: string;
  onChangeQuery: (query: string) => void;
  filterLabel: FilterLabel;
  onOpenFilter: () => void;
};

/** Above the notes: the tip, the search field (Android; iOS searches in the header) and the filter button. */
export const NotesListHeader = ({
  showTip,
  onDismissTip,
  query,
  searchPlaceholder,
  onChangeQuery,
  filterLabel,
  onOpenFilter,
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
          placeholderTextColor={colors.searchPlaceholder}
          accessibilityLabel={t('notes.searchPlaceholder')}
          returnKeyType="search"
          submitBehavior="blurAndSubmit"
          clearButtonMode="while-editing"
          style={[typography.body, styles.search, { backgroundColor: colors.searchField, color: colors.text }]}
        />
      )}
      <FilterButton label={filterLabel.text} icon={filterLabel.icon} color={filterLabel.color} onPress={onOpenFilter} />
    </View>
  );
};
