import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { Stack } from 'expo-router';
import type { RefObject } from 'react';
import { Platform, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import type { AnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SearchBarCommands } from 'react-native-screens';

import type { IllustrationKind } from '@/components/illustrations/types';
import { listBottomPadding } from '@/components/list-bottom-padding';
import type { HistoryFilter as Filter } from '@/domain/history';
import { SectionHeader } from '@/features/home/components/SectionHeader';
import { openReminder } from '@/features/home/home-navigation';
import { useT } from '@/i18n';
import { searchBarColors, space, useTheme, NO_SCROLL_BARS } from '@/theme';

import { HistoryEmpty } from './components/HistoryEmpty';
import { HistoryFilter } from './components/HistoryFilter';
import { HistoryRowContainer } from './components/HistoryRowContainer';
import { historyKeyOf, historyTypeOf, type HistoryListItem } from './history-list';
import { styles } from './HistoryScreen.styles';

type HistoryScreenProps = {
  data: HistoryListItem[];
  query: string;
  filter: Filter;
  /** The empty state's illustration float (still while the screen is not focused). */
  emptyIllustrationStyle?: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
  /** The empty state's texts, or null while there are results. */
  empty: { title: string; body: string | null; illustration: IllustrationKind } | null;
  searchPlaceholder: string;
  searchBarRef: RefObject<SearchBarCommands | null>;
  onChangeQuery: (q: string) => void;
  onSubmitSearch: () => void;
  onSearchButtonPress: () => void;
  onClearSearch: () => void;
  onChangeFilter: (f: Filter) => void;
};

/** Past occurrences by day, with an All / Done / Missed filter and title search. */
export const HistoryScreen = ({
  data,
  query,
  filter,
  empty,
  emptyIllustrationStyle,
  searchPlaceholder,
  searchBarRef,
  onChangeQuery,
  onSubmitSearch,
  onSearchButtonPress,
  onClearSearch,
  onChangeFilter,
}: HistoryScreenProps) => {
  const t = useT();
  const { colors, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const isIos = Platform.OS === 'ios';

  const renderItem: ListRenderItem<HistoryListItem> = ({ item }) =>
    item.type === 'header' ? (
      <SectionHeader title={item.label} />
    ) : (
      <HistoryRowContainer item={item.item} isFirst={item.isFirst} isLast={item.isLast} onPress={openReminder} />
    );

  const header = (
    <View style={styles.header}>
      {isIos ? null : (
        <TextInput
          value={query}
          onChangeText={onChangeQuery}
          placeholder={searchPlaceholder}
          placeholderTextColor={colors.searchPlaceholder}
          accessibilityLabel={t('history.searchPlaceholder')}
          returnKeyType="search"
          submitBehavior="blurAndSubmit" // Search closes the keyboard so the results are in view
          onSubmitEditing={onSubmitSearch}
          clearButtonMode="while-editing"
          style={[typography.body, styles.search, { backgroundColor: colors.searchField, color: colors.text }]}
        />
      )}
      <HistoryFilter value={filter} onChange={onChangeFilter} />
    </View>
  );

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      {isIos ? (
        <Stack.Screen
          options={{
            headerSearchBarOptions: {
              ref: searchBarRef,
              placeholder: searchPlaceholder,
              ...searchBarColors(colors),
              autoCapitalize: 'none',
              onChangeText: (e) => onChangeQuery(e.nativeEvent.text),
              onSearchButtonPress,
              onCancelButtonPress: onClearSearch,
            },
          }}
        />
      ) : null}
      <FlashList {...NO_SCROLL_BARS}
        data={data}
        renderItem={renderItem}
        keyExtractor={historyKeyOf}
        getItemType={historyTypeOf}
        ListHeaderComponent={header}
        ListEmptyComponent={
          empty ? (
            <HistoryEmpty
              title={empty.title}
              body={empty.body}
              illustration={empty.illustration}
              illustrationStyle={emptyIllustrationStyle}
            />
          ) : null
        }
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingTop: space.md, paddingBottom: listBottomPadding(Platform.OS, insets.bottom), paddingHorizontal: space.lg }}
      />
    </View>
  );
};
