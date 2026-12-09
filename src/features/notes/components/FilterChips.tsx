import { memo } from 'react';
import { ScrollView } from 'react-native';

import { categoryDisplayName, type NoteCategory, type NotesFilter } from '@/domain/notes';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { categoryColor } from '@/theme/category-colors';

import { categoryIconSpec } from '../constants';
import { FilterChip } from './FilterChip';
import { styles } from './FilterChips.styles';

type FilterChipsProps = {
  categories: NoteCategory[];
  filter: NotesFilter;
  showNone: boolean;
  onChange: (filter: NotesFilter) => void;
  onEditCategories: () => void;
};

/** All · each category · No category · Archived · Edit categories, in one horizontal row. */
export const FilterChips = memo(({ categories, filter, showNone, onChange, onEditCategories }: FilterChipsProps) => {
  const t = useT();
  const { scheme } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={t('notes.filters')}
      style={styles.scroller}
      contentContainerStyle={styles.row}>
      <FilterChip label={t('notes.filterAll')} selected={filter.kind === 'all'} onPress={() => onChange({ kind: 'all' })} />
      {categories.map((c) => (
        <FilterChip
          key={c.id}
          label={categoryDisplayName(c, t)}
          icon={categoryIconSpec(c.icon)}
          tint={categoryColor(c.color, scheme)}
          selected={filter.kind === 'category' && filter.id === c.id}
          onPress={() => onChange({ kind: 'category', id: c.id })}
        />
      ))}
      {showNone ? (
        <FilterChip label={t('notes.filterNone')} selected={filter.kind === 'none'} onPress={() => onChange({ kind: 'none' })} />
      ) : null}
      <FilterChip
        label={t('notes.filterArchived')}
        icon="archive"
        selected={filter.kind === 'archived'}
        onPress={() => onChange({ kind: 'archived' })}
      />
      <FilterChip label={t('notes.editCategories')} icon="edit" selected={false} onPress={onEditCategories} />
    </ScrollView>
  );
});
FilterChips.displayName = 'FilterChips';
