import { memo } from 'react';
import { ScrollView } from 'react-native';

import { ALL_NOTES, categoryDisplayName, isAllNotes, type NoteCategory, type NotesFilter } from '@/domain/notes';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { categoryColor } from '@/theme/category-colors';

import { categoryIconSpec } from '../constants';
import { FilterChip } from './FilterChip';
import { styles } from './FilterChips.styles';

/** Today's chips are single-select: a chip is selected when the filter is exactly its one entry. */
const isOnly = (filter: NotesFilter, only: Partial<NotesFilter>): boolean => {
  const want = { ...ALL_NOTES, ...only };
  return (
    filter.noCategory === want.noCategory &&
    filter.archived === want.archived &&
    filter.categoryIds.length === want.categoryIds.length &&
    filter.categoryIds.every((id, i) => id === want.categoryIds[i])
  );
};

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
      <FilterChip label={t('notes.filterAll')} selected={isAllNotes(filter)} onPress={() => onChange(ALL_NOTES)} />
      {categories.map((c) => (
        <FilterChip
          key={c.id}
          label={categoryDisplayName(c, t)}
          icon={categoryIconSpec(c.icon)}
          tint={categoryColor(c.color, scheme)}
          selected={isOnly(filter, { categoryIds: [c.id] })}
          onPress={() => onChange({ ...ALL_NOTES, categoryIds: [c.id] })}
        />
      ))}
      {showNone ? (
        <FilterChip label={t('notes.filterNone')} selected={isOnly(filter, { noCategory: true })} onPress={() => onChange({ ...ALL_NOTES, noCategory: true })} />
      ) : null}
      <FilterChip
        label={t('notes.filterArchived')}
        icon="archive"
        selected={isOnly(filter, { archived: true })}
        onPress={() => onChange({ ...ALL_NOTES, archived: true })}
      />
      <FilterChip label={t('notes.editCategories')} icon="edit" selected={false} onPress={onEditCategories} />
    </ScrollView>
  );
});
FilterChips.displayName = 'FilterChips';
