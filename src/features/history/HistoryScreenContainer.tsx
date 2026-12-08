import { useCallback, useMemo, useRef } from 'react';
import { Keyboard } from 'react-native';
import type { SearchBarCommands } from 'react-native-screens';

import { useT } from '@/i18n';
import { useTextScale } from '@/theme/useTextScale';

import { emptyTexts } from './empty-texts';
import { flattenHistory } from './history-list';
import { HistoryScreen } from './HistoryScreen';
import { useHistoryViewModel } from './use-history-view-model';

/** History's behaviour: the view model, search submit / blur, and the empty-state texts. */
export const HistoryScreenContainer = () => {
  const vm = useHistoryViewModel();
  const t = useT();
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
  const onClearSearch = useCallback(() => setQuery(''), [setQuery]);
  // Larger text: the short placeholder fits the search field instead of truncating ("Search remin…").
  const { isEnlarged } = useTextScale();
  const searchPlaceholder = t(isEnlarged ? 'history.searchPlaceholderShort' : 'history.searchPlaceholder');
  const data = useMemo(() => flattenHistory(vm.days), [vm.days]);
  const empty = vm.isEmpty ? emptyTexts(vm.filter, vm.query.trim().length > 0, t) : null;

  return (
    <HistoryScreen
      data={data}
      query={vm.query}
      filter={vm.filter}
      empty={empty}
      searchPlaceholder={searchPlaceholder}
      searchBarRef={searchBarRef}
      onChangeQuery={setQuery}
      onSubmitSearch={onSubmitSearch}
      onSearchButtonPress={onSearchButtonPress}
      onClearSearch={onClearSearch}
      onChangeFilter={vm.setFilter}
    />
  );
};
