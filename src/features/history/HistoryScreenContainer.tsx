import { useIsFocused } from 'expo-router';
import { useCallback, useMemo, useRef } from 'react';
import { Keyboard } from 'react-native';
import type { SearchBarCommands } from 'react-native-screens';

import { useIdleFloat } from '@/components/delight/use-idle-float';
import { useT } from '@/i18n';
import { useTextScale } from '@/theme/useTextScale';

import { emptyTexts } from './empty-texts';
import { flattenHistory } from './history-list';
import { HistoryScreen } from './HistoryScreen';
import { useHistorySelection } from './use-history-selection';
import { useHistoryViewModel } from './use-history-view-model';

/** History's behaviour: the view model, search submit / blur, the empty-state texts and its illustration's float. */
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
  const selection = useHistorySelection(vm.days, vm.now);
  const empty = vm.isEmpty ? emptyTexts(vm.filter, vm.query.trim().length > 0, t) : null;
  // The empty state's illustration floats only while History is the screen in front.
  const isFocused = useIsFocused();
  const emptyIllustrationStyle = useIdleFloat(isFocused && empty !== null);

  return (
    <HistoryScreen
      data={data}
      query={vm.query}
      filter={vm.filter}
      empty={empty}
      emptyIllustrationStyle={emptyIllustrationStyle}
      searchPlaceholder={searchPlaceholder}
      searchBarRef={searchBarRef}
      onChangeQuery={setQuery}
      onSubmitSearch={onSubmitSearch}
      onSearchButtonPress={onSearchButtonPress}
      onClearSearch={onClearSearch}
      onChangeFilter={vm.setFilter}
      selection={selection}
    />
  );
};
