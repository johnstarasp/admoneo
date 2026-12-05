import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type HomeItem, startOfDay } from '@/domain/home';
import { askSkipOrDelete, confirmDelete } from '@/features/shared/delete-prompts';
import { haptics } from '@/features/shared/haptics';
import { useT } from '@/i18n';
import { space, useTheme } from '@/theme';

import { AddButton } from './components/AddButton';
import { DiagnosticsConsentCard } from './components/DiagnosticsConsentCard';
import { EmptyState } from './components/EmptyState';
import { HomeHeader } from './components/HomeHeader';
import { NextUpCard } from './components/NextUpCard';
import { ReminderRow } from './components/ReminderRow';
import { SectionHeader } from './components/SectionHeader';
import { SignInCard } from './components/SignInCard';
import {
  useHomeViewModel,
  type HomeActionSource,
  type HomeSection,
  type HomeSectionKey,
} from './use-home-view-model';

type ListItem =
  | { type: 'header'; key: HomeSectionKey }
  | { type: 'row'; item: HomeItem; showDay: boolean; isLast: boolean };

/**
 * Sections flattened for FlashList: a header item followed by its rows. Rows under Later, and overdue rows
 * from an earlier day (listed under Today), show their day: a bare "7:42 PM" would read as later today.
 */
function flatten(sections: HomeSection[], todayStart: number): ListItem[] {
  const out: ListItem[] = [];
  for (const s of sections) {
    out.push({ type: 'header', key: s.key });
    s.items.forEach((item, i) => {
      const showDay = s.key === 'later' || item.occurrence.fireAt < todayStart;
      out.push({ type: 'row', item, showDay, isLast: i === s.items.length - 1 });
    });
  }
  return out;
}

const keyOf = (i: ListItem) => (i.type === 'header' ? `header:${i.key}` : i.item.occurrence.id);
const typeOf = (i: ListItem) => i.type;

const openReminder = (item: HomeItem) =>
  router.push({ pathname: '/reminder/[id]', params: { id: item.reminder.id } });
const editReminder = (id: string) => router.push({ pathname: '/reminder/[id]/edit', params: { id } });
const addReminder = () => router.push('/reminder/new');
const openHistory = () => router.push('/history');
const openSettings = () => router.push('/settings');

export function HomeScreen() {
  const vm = useHomeViewModel();
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { onDone, onSnooze, onDelete, onSkip, onDeleteReminder } = vm;

  const done = useCallback(
    (occId: string, source: HomeActionSource) => {
      haptics.success();
      onDone(occId, source);
    },
    [onDone],
  );
  const snooze = useCallback(
    (occId: string, source: HomeActionSource) => {
      haptics.light();
      onSnooze(occId, source);
    },
    [onSnooze],
  );
  const heroDone = useCallback((occId: string) => done(occId, 'hero'), [done]);
  const heroSnooze = useCallback((occId: string) => snooze(occId, 'hero'), [snooze]);
  const remove = useCallback(
    (item: HomeItem) => {
      const { title } = item.reminder;
      haptics.light();
      if (onDelete(item) === 'askSkipOrDelete') {
        askSkipOrDelete(title, t, { onSkip: () => onSkip(item.occurrence.id), onDelete: () => onDeleteReminder(item) });
      } else {
        confirmDelete(title, t, () => onDeleteReminder(item));
      }
    },
    [onDelete, onSkip, onDeleteReminder, t],
  );

  const todayStart = startOfDay(vm.now);
  const data = useMemo(() => flatten(vm.sections, todayStart), [vm.sections, todayStart]);

  const renderItem: ListRenderItem<ListItem> = ({ item }) =>
    item.type === 'header' ? (
      <SectionHeader title={t(`home.${item.key}`)} />
    ) : (
      <ReminderRow
        item={item.item}
        isOverdue={item.item.occurrence.status !== 'done' && item.item.occurrence.fireAt <= vm.now}
        showDay={item.showDay}
        isLast={item.isLast}
        onPress={openReminder}
        onDone={done}
        onSnooze={snooze}
        onDelete={remove}
      />
    );

  const header = (
    <View>
      <HomeHeader subtitle={vm.subtitle} onHistory={openHistory} onSettings={openSettings} />
      {vm.showConsentCard ? <DiagnosticsConsentCard onAnswer={vm.answerConsent} /> : null}
      {/* Settings opens with Account at the top. */}
      {vm.showSignInCard ? <SignInCard onSignIn={openSettings} onDismiss={vm.dismissSignInCard} /> : null}
      {vm.nextUp ? (
        <NextUpCard
          item={vm.nextUp}
          onOpen={openReminder}
          onDone={heroDone}
          onSnooze={heroSnooze}
          onEdit={editReminder}
        />
      ) : null}
    </View>
  );

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <FlashList
        data={data}
        renderItem={renderItem}
        keyExtractor={keyOf}
        getItemType={typeOf}
        extraData={vm.now} // re-runs renderItem each minute; memoized rows re-render only if isOverdue flips
        ListHeaderComponent={header}
        ListEmptyComponent={vm.isEmpty ? <EmptyState onAdd={addReminder} /> : null}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{
          paddingTop: insets.top + space.sm,
          paddingBottom: insets.bottom + 120,
          paddingHorizontal: space.lg,
        }}
      />
      {/* Solid strip behind the status bar so rows scrolling up never show through it. */}
      <View
        pointerEvents="none"
        testID="status-bar-backdrop"
        style={[styles.statusBackdrop, { height: insets.top, backgroundColor: colors.background }]}
      />
      {vm.isEmpty ? null : (
        <AddButton onPress={addReminder} style={[styles.fab, { bottom: insets.bottom + space.lg }]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  statusBackdrop: { position: 'absolute', top: 0, left: 0, right: 0 },
  fab: { position: 'absolute', right: space.xl },
});
