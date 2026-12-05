import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { router, Stack } from 'expo-router';
import { useCallback, useMemo, useRef } from 'react';
import { Keyboard, Platform, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SearchBarCommands } from 'react-native-screens';

import type { HomeItem } from '@/domain/home';
import { SectionHeader } from '@/features/home/components/SectionHeader';
import { useT } from '@/i18n';
import { radii, space, useTheme } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import { HistoryEmpty } from './components/HistoryEmpty';
import { HistoryFilter } from './components/HistoryFilter';
import { HistoryRow } from './components/HistoryRow';
import { useHistoryViewModel, type HistoryDay } from './use-history-view-model';

type ListItem =
  | { type: 'header'; key: string; label: string }
  | { type: 'row'; key: string; item: HomeItem; isFirst: boolean; isLast: boolean };

function flatten(days: HistoryDay[]): ListItem[] {
  const out: ListItem[] = [];
  for (const d of days) {
    out.push({ type: 'header', key: `day:${d.dayStart}`, label: d.label });
    d.items.forEach((item, i) =>
      out.push({ type: 'row', key: item.occurrence.id, item, isFirst: i === 0, isLast: i === d.items.length - 1 }),
    );
  }
  return out;
}

const keyOf = (i: ListItem) => i.key;
const typeOf = (i: ListItem) => i.type;
const openReminder = (item: HomeItem) =>
  router.push({ pathname: '/reminder/[id]', params: { id: item.reminder.id } });

/** Past occurrences by day, with an All / Done / Missed filter and title search. */
export function HistoryScreen() {
  const vm = useHistoryViewModel();
  const t = useT();
  const { colors, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const { setQuery, submitSearch } = vm;
  const onSubmitSearch = useCallback(() => {
    Keyboard.dismiss();
    submitSearch();
  }, [submitSearch]);
  // The native iOS search bar owns its keyboard: Keyboard.dismiss() does not reach it, so blur it through its ref.
  const searchBarRef = useRef<SearchBarCommands | null>(null);
  const onSearchButtonPress = useCallback(() => {
    searchBarRef.current?.blur();
    submitSearch();
  }, [submitSearch]);
  const isIos = Platform.OS === 'ios';
  // Larger text: the short placeholder fits the search field instead of truncating ("Search remin…").
  const { isEnlarged } = useTextScale();
  const searchPlaceholder = t(isEnlarged ? 'history.searchPlaceholderShort' : 'history.searchPlaceholder');

  const data = useMemo(() => flatten(vm.days), [vm.days]);

  const renderItem: ListRenderItem<ListItem> = ({ item }) =>
    item.type === 'header' ? (
      <SectionHeader title={item.label} />
    ) : (
      <HistoryRow item={item.item} isFirst={item.isFirst} isLast={item.isLast} onPress={openReminder} />
    );

  const header = (
    <View style={styles.header}>
      {isIos ? null : (
        <TextInput
          value={vm.query}
          onChangeText={setQuery}
          placeholder={searchPlaceholder}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={t('history.searchPlaceholder')}
          returnKeyType="search"
          submitBehavior="blurAndSubmit" // Search closes the keyboard so the results are in view
          onSubmitEditing={onSubmitSearch}
          clearButtonMode="while-editing"
          style={[typography.body, styles.search, { backgroundColor: colors.cardPressed, color: colors.text }]}
        />
      )}
      <HistoryFilter value={vm.filter} onChange={vm.setFilter} />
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
              autoCapitalize: 'none',
              onChangeText: (e) => setQuery(e.nativeEvent.text),
              onSearchButtonPress,
              onCancelButtonPress: () => setQuery(''),
            },
          }}
        />
      ) : null}
      <FlashList
        data={data}
        renderItem={renderItem}
        keyExtractor={keyOf}
        getItemType={typeOf}
        ListHeaderComponent={header}
        ListEmptyComponent={
          vm.isEmpty ? <HistoryEmpty filter={vm.filter} isSearching={vm.query.trim().length > 0} /> : null
        }
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingTop: space.md, paddingBottom: insets.bottom + space.xl, paddingHorizontal: space.lg }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { gap: space.md },
  search: { minHeight: 44, borderRadius: radii.md, paddingHorizontal: space.md },
});
